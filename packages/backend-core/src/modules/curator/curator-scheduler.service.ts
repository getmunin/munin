import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import type { Db } from '@getmunin/db';
import { sql } from 'drizzle-orm';
import {
  ActorIdentity,
  RequestContextStore,
  parseEnvCron,
  parseEnvDisableFlag,
  type RequestContext,
} from '@getmunin/core';
import { CURATOR_SCHEDULER_ACTOR } from '@getmunin/types';
import { randomUUID } from 'node:crypto';
import { DB } from '../../common/db/db.module.ts';
import { runScheduledTick } from '../../common/scheduler-lock/index.ts';
import { CuratorJobsService } from './curator-jobs.service.ts';
import {
  CRM_HYGIENE_DEDUPE_KEY,
  KB_REVIEW_SKILL_URI,
  crmHygieneTargets,
  firstTouchTargets,
  journeyOptimiseTargets,
  kbSweepTargets,
  type SweepTarget,
} from './sweep-targets.ts';

const JOURNEYS_OPTIMISE_PROMPT =
  'Weekly journey optimisation pass. For each live journey with settings.optimiser set to "weekly", follow skill://journeys/optimise-journey: read its results and propose at most one change as a new draft version for a person to review.';
const CRM_HYGIENE_PROMPT =
  'Run a CRM hygiene pass. Follow the skill. First fetch dismissed pairs via crm_list_merge_proposals so you do not refile rejected pairs. Then list contacts, build suspect pairs, judge each, and file high-confidence pairs as structured proposals via crm_propose_merge. Stop when there are no more new pairs to propose.';
const OUTREACH_FIRST_TOUCH_PROMPT =
  'Run an outreach first-touch drafting pass. Follow skill://outreach/draft-first-touch-email exactly. List enabled campaigns, materialise each segment via crm_list_contacts_in_segment, dedupe via outreach_list_proposals, ground each draft in kb_search results, and file every new draft via outreach_propose_first_touch. Do NOT approve or send anything — drafts go to the operator review queue.';

interface SweepDef {
  name: string;
  cron: string | null;
  jobUri: string;
  userPrompt?: string;
  dedupeKey: string;
  targets: (db: Db) => Promise<SweepTarget[]>;
}

const SWEEP_SPREAD_SECONDS_PER_ORG = 60;
const SWEEP_SPREAD_MAX_SECONDS = 4 * 60 * 60;

export function sweepSpreadSeconds(orgCount: number): number {
  const span = Math.max(orgCount - 1, 0) * SWEEP_SPREAD_SECONDS_PER_ORG;
  return Math.min(span, SWEEP_SPREAD_MAX_SECONDS);
}

@Injectable()
export class CuratorSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(CuratorSchedulerService.name);
  private readonly disabled =
    parseEnvDisableFlag('MUNIN_CURATOR_SCHEDULER_DISABLED') ||
    process.env.NODE_ENV === 'test';

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly jobs: CuratorJobsService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    if (this.disabled) {
      this.logger.log('curator scheduler disabled');
      return;
    }

    const sweeps: SweepDef[] = [
      {
        name: 'curator-kb-sweep',
        cron: parseEnvCron({ name: 'MUNIN_CURATOR_KB_SWEEP_CRON', default: CronExpression.EVERY_WEEK }),
        jobUri: KB_REVIEW_SKILL_URI,
        dedupeKey: 'kb-sweep:scheduled',
        targets: kbSweepTargets,
      },
      {
        name: 'curator-crm-hygiene',
        cron: parseEnvCron({ name: 'MUNIN_CURATOR_CRM_HYGIENE_CRON', default: CronExpression.EVERY_WEEK }),
        jobUri: 'skill://crm/clean-contact-data',
        userPrompt: CRM_HYGIENE_PROMPT,
        dedupeKey: CRM_HYGIENE_DEDUPE_KEY,
        targets: crmHygieneTargets,
      },
      {
        name: 'curator-outreach-first-touch',
        cron: parseEnvCron({
          name: 'MUNIN_CURATOR_OUTREACH_FIRST_TOUCH_CRON',
          default: CronExpression.EVERY_WEEK,
        }),
        jobUri: 'skill://outreach/draft-first-touch-email',
        userPrompt: OUTREACH_FIRST_TOUCH_PROMPT,
        dedupeKey: 'outreach-first-touch:scheduled',
        targets: firstTouchTargets,
      },
      {
        name: 'curator-journeys-optimise',
        cron: parseEnvCron({
          name: 'MUNIN_CURATOR_JOURNEYS_OPTIMISE_CRON',
          default: CronExpression.EVERY_WEEK,
        }),
        jobUri: 'skill://journeys/optimise-journey',
        userPrompt: JOURNEYS_OPTIMISE_PROMPT,
        dedupeKey: 'journeys-optimise:scheduled',
        targets: journeyOptimiseTargets,
      },
    ];

    for (const sweep of sweeps) {
      if (sweep.cron === null) {
        this.logger.log(`${sweep.name} disabled by env`);
        continue;
      }
      const job = new CronJob(sweep.cron, () => {
        void runScheduledTick(this.db, `curator-scheduler:${sweep.name}`, this.logger, () =>
          this.runSweep(sweep),
        );
      });
      this.registry.addCronJob(sweep.name, job);
      job.start();
      this.logger.log(`${sweep.name} scheduled with "${sweep.cron}"`);
    }
  }

  private async runSweep(sweep: SweepDef): Promise<void> {
    const targets = await sweep.targets(this.db);
    if (targets.length === 0) {
      this.logger.log(`${sweep.name} has nothing to do for any org`);
      return;
    }

    const spreadSeconds = sweepSpreadSeconds(targets.length);
    if (spreadSeconds > 0) {
      this.logger.log(
        `${sweep.name} spreading ${targets.length} orgs over ${Math.round(spreadSeconds / 60)} min`,
      );
    }

    for (const target of targets) {
      if (target.skippedConversations) {
        this.logger.warn(
          `${sweep.name} leaves ${target.skippedConversations} conversation(s) unreviewed for org ${target.orgId}: over the per-pass limit`,
        );
      }
      try {
        await this.enqueueAsOrg(target, sweep, Math.floor(Math.random() * spreadSeconds));
      } catch (err) {
        this.logger.warn(
          `${sweep.name} enqueue failed for org ${target.orgId}: ${describe(err)}`,
        );
      }
    }
  }

  private async enqueueAsOrg(
    target: SweepTarget,
    sweep: SweepDef,
    delaySeconds: number,
  ): Promise<void> {
    const { orgId } = target;
    const userPrompt = target.userPrompt ?? sweep.userPrompt;
    if (!userPrompt) throw new Error(`${sweep.name} has no prompt`);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'off', true)`);
      await tx.execute(sql`SELECT set_config('app.org_id', ${orgId}, true)`);
      await tx.execute(sql`SELECT set_config('app.end_user_id', '', true)`);
      const actor = new ActorIdentity(
        'admin_agent',
        CURATOR_SCHEDULER_ACTOR,
        orgId,
        ['*'],
        ['admin'],
      );
      const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
      await RequestContextStore.run(ctx, async () => {
        const result = await this.jobs.enqueue({
          jobUri: sweep.jobUri,
          userPrompt,
          sourceEventType: `scheduler.${sweep.name}`,
          sourceEventPayload: target.sourceEventPayload,
          dedupeKey: sweep.dedupeKey,
          delaySeconds,
        });
        if (result.alreadyPending) {
          this.logger.log(
            `${sweep.name} already pending for org ${orgId} (job ${result.job.id})`,
          );
        } else {
          this.logger.log(
            `${sweep.name} enqueued for org ${orgId} (job ${result.job.id})`,
          );
        }
      });
    });
  }
}

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
