import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { McpTool } from '@getmunin/mcp-toolkit';
import { SlackService } from './slack.service.ts';

const EmptyInput = z.object({});

const LinkUserInput = z.object({
  slackUserId: z
    .string()
    .min(1)
    .max(32)
    .describe('Slack member ID (profile → three-dot menu → Copy member ID, e.g. U0123456789)'),
  userId: z.string().min(1).max(64).describe('Munin user ID of the org member (usr_…)'),
});

const UnlinkUserInput = z.object({
  slackUserId: z.string().min(1).max(32),
});

const RemoveRouteInput = z.object({
  routeId: z.string().uuid().describe('Route id from slack_get_status (integration.routes[].id)'),
});

const SetRoutingInputSchema = z.object({
  slackChannelId: z
    .string()
    .min(1)
    .max(32)
    .describe('Slack channel ID (e.g. C0123456789), not the #name'),
  purpose: z
    .enum(['default', 'escalations', 'approvals', 'content'])
    .optional()
    .describe(
      "'default' (all mirrored conversations; required before mirroring starts), 'escalations' (handover alerts; falls back to the default channel when unset), 'approvals' (approval-queue notifications: CRM merge proposals, outreach drafts, KB curation candidates; falls back to escalations, then default), or 'content' (CMS publish announcements; falls back to default)",
    ),
  mention: z
    .string()
    .max(64)
    .optional()
    .describe(
      'Optional Slack mention prepended to escalation alerts, e.g. <!here> or <!subteam^S0123456789>',
    ),
  convChannelId: z
    .string()
    .max(64)
    .optional()
    .describe(
      'Optional source-channel override: conversations arriving on this Munin conversation channel (see conv_list_channels) mirror into the given Slack channel instead of the default',
    ),
});

@Injectable()
export class SlackAdminTools {
  constructor(@Inject(SlackService) private readonly slack: SlackService) {}

  @McpTool({
    name: 'slack_get_install_url',
    title: 'Slack: Get install link',
    description:
      "Return a link that connects a Slack workspace to this org. The link opens Munin first: it only continues to Slack's approval screen in a browser signed in to Munin as an owner or admin of this org, and the install must finish in that same browser and session; anyone else is sent back to the dashboard and nothing is connected. Approving in Slack additionally needs a Slack workspace admin. Each approval round trip completes at most once, and the link expires after 10 minutes (call again for a fresh one). After installing, pick a channel with slack_set_routing. Fails when the deployment has no Slack app configured (SLACK_CLIENT_ID / SLACK_CLIENT_SECRET).",
    audiences: ['admin'],
    scopes: ['slack:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  getInstallUrl() {
    return this.slack.installUrl();
  }

  @McpTool({
    name: 'slack_get_status',
    title: 'Slack: Get status',
    description:
      'Show the org\'s Slack connection: whether the deployment has a Slack app configured, the connected workspace, channel routing, and mirror-delivery counts (pending + failed in the last 24h). The bot token is never returned.',
    audiences: ['admin'],
    scopes: ['slack:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  getStatus() {
    return this.slack.status();
  }

  @McpTool({
    name: 'slack_list_channels',
    title: 'Slack: List channels',
    description:
      "List the public channels in the org's connected Slack workspace (id, #name, and whether the bot is already a member). Use to pick a channel ID for slack_set_routing without asking the operator to look it up in Slack. Archived and private channels are not included.",
    audiences: ['admin'],
    scopes: ['slack:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listChannels() {
    return this.slack.listChannels();
  }

  @McpTool({
    name: 'slack_set_routing',
    title: 'Slack: Set channel routing',
    description:
      "Point conversation mirroring at a Slack channel. purpose 'default' receives every conversation as a thread; purpose 'escalations' receives handover alerts (optionally with a mention); purpose 'approvals' receives approval-queue notifications (CRM merge proposals, outreach drafts, KB curation candidates) with approve/dismiss buttons; purpose 'content' receives an announcement whenever a CMS entry is published, linking the live article when the collection has a liveUrl template; convChannelId scopes a route to one source conversation channel (e.g. widget → #support-chat, email → #support-email). Calling again with the same purpose or convChannelId replaces that route. Every route needs its own Slack channel. Several Munin orgs in one workspace may route into the same Slack channel; while they share it, each top-level message carries its org's name. Routing into a channel another org already uses requires the caller to be a member of that Slack channel, matched through the Slack account that uses their Munin email address. The response includes botInChannel — when false, invite the bot in Slack (/invite) before messages can post — and sharedChannel, true when another Munin org also routes into that channel.",
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: SetRoutingInputSchema,
    readOnlyHint: false,
    destructiveHint: true,
  })
  setRouting(args: z.infer<typeof SetRoutingInputSchema>) {
    return this.slack.setRouting(args);
  }

  @McpTool({
    name: 'slack_remove_route',
    title: 'Slack: Remove a route',
    description:
      "Remove one Slack channel route by id (the routes listed by slack_get_status). Use it to stop a purpose such as escalations from having its own channel — it then falls back as described in slack_set_routing — or to drop a per-source-channel override. The org's default route cannot be removed; repoint it with slack_set_routing instead. Existing threads stay where they are.",
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: RemoveRouteInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  removeRoute(args: z.infer<typeof RemoveRouteInput>) {
    return this.slack.removeRoute(args);
  }

  @McpTool({
    name: 'slack_send_test_message',
    title: 'Slack: Send test message',
    description:
      'Post a test message to the configured default Slack channel to verify the connection end-to-end. Fails with a specific error when the workspace is not connected, no default route is set, or the bot has not been invited to the channel.',
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: EmptyInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  sendTest() {
    return this.slack.sendTest();
  }

  @McpTool({
    name: 'slack_list_user_links',
    title: 'Slack: List user links',
    description:
      'List the Slack-user ↔ Munin-member links used to attribute thread replies and button clicks. Links are created automatically on first use when a full member of the connected workspace has a Slack profile email that matches an org member (guests and users from other workspaces are never matched), or manually with slack_link_user.',
    audiences: ['admin'],
    scopes: ['slack:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listUserLinks() {
    return this.slack.listUserLinks();
  }

  @McpTool({
    name: 'slack_link_user',
    title: 'Slack: Link a user',
    description:
      'Manually link a Slack user (U… member ID) to a Munin org member so their thread replies and button clicks are attributed to that member. Use when the Slack profile email does not match the member email, or to let a workspace guest act. A linked user from another Slack workspace (Slack Connect) is still refused. Linking again replaces the previous mapping for that Slack user.',
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: LinkUserInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  linkUser(args: z.infer<typeof LinkUserInput>) {
    return this.slack.linkUser(args);
  }

  @McpTool({
    name: 'slack_unlink_user',
    title: 'Slack: Unlink a user',
    description:
      'Remove a Slack-user ↔ Munin-member link. Their next thread reply or button click is rejected until re-linked (manually or by email auto-match).',
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: UnlinkUserInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  unlinkUser(args: z.infer<typeof UnlinkUserInput>) {
    return this.slack.unlinkUser(args);
  }

  @McpTool({
    name: 'slack_disconnect',
    title: 'Slack: Disconnect workspace',
    description:
      'Disconnect the org\'s Slack workspace. Deletes the stored bot token, channel routing, and all conversation/message thread links; existing Slack messages remain in Slack. Conversations in Munin are unaffected. Reconnect any time with slack_get_install_url.',
    audiences: ['admin'],
    scopes: ['slack:write'],
    input: EmptyInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  disconnect() {
    return this.slack.disconnect();
  }
}
