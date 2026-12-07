import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../cn"

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] leading-[18px] font-medium whitespace-nowrap before:content-[''] before:size-[6px] before:rounded-full before:bg-current",
  {
    variants: {
      variant: {
        default: "bg-ink/[0.06] text-ink dark:bg-white/[0.08] dark:text-foreground",
        secondary: "bg-ink/[0.06] text-ink-mute dark:bg-white/[0.08]",
        outline: "border-[1px] border-ink/15 text-ink-soft dark:border-white/20 dark:text-foreground",
        cobalt: "bg-cobalt-tint text-cobalt dark:text-cobalt-soft",
        destructive: "bg-alert-bad text-alert-bad-ink",
        warning: "bg-warning-tint text-warning",
        success: "bg-success-tint text-success",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants, type BadgeProps }
