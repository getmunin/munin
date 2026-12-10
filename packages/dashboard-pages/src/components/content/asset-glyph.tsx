import { File, FileAudio, FileVideo, Image as ImageIcon } from 'lucide-react';
import type { AssetKind } from '../../lib/asset-kind';

const ICONS = { image: ImageIcon, video: FileVideo, audio: FileAudio, document: File } as const;

export function AssetKindIcon({ kind, className }: { kind: AssetKind; className?: string }) {
  const Icon = ICONS[kind];
  return <Icon aria-hidden className={className} />;
}
