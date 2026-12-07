import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "../cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-input border-[1px] border-rule-field bg-paper px-4 py-2 text-base md:text-sm text-ink transition-[border-color,box-shadow] duration-fast ease-munin outline-none placeholder:text-ink-mute focus-visible:border-cobalt focus-visible:ring-[3px] focus-visible:ring-cobalt/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:bg-card dark:text-foreground dark:border-rule-field dark:focus-visible:border-cobalt-soft dark:focus-visible:ring-cobalt-soft/30",
        className
      )}
      {...props}
    />
  )
}

export { Input }
