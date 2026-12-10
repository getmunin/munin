import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "../cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border-[1px] border-transparent text-[14px] font-semibold tracking-[-0.006em] transition-[background-color,color,border-color,box-shadow,transform] duration-fast ease-munin outline-none select-none active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-ink text-paper hover:bg-ink/85 dark:bg-paper dark:text-ink dark:hover:bg-paper/85",
        outline:
          "border-ink/15 bg-transparent text-ink hover:border-ink/30 hover:bg-ink/[0.05] dark:border-white/20 dark:text-foreground dark:hover:border-white/35 dark:hover:bg-white/[0.08]",
        secondary:
          "bg-ink/[0.06] text-ink hover:bg-ink/[0.1] dark:bg-white/[0.08] dark:text-foreground dark:hover:bg-white/[0.13]",
        ghost:
          "text-ink hover:bg-ink/[0.05] dark:text-foreground dark:hover:bg-white/[0.08]",
        accent:
          "bg-cobalt text-paper hover:bg-cobalt-deep dark:bg-cobalt-soft dark:text-ink dark:hover:bg-cobalt-soft/85",
        accentOutline:
          "border-cobalt/40 bg-transparent text-cobalt hover:border-cobalt hover:bg-cobalt-tint dark:border-cobalt-soft/50 dark:text-cobalt-soft dark:hover:border-cobalt-soft dark:hover:bg-cobalt-tint",
        destructive:
          "border-destructive/40 bg-transparent text-destructive hover:border-destructive hover:bg-destructive hover:text-destructive-foreground",
        link:
          "border-0 bg-transparent text-cobalt font-medium underline-offset-4 hover:underline hover:text-cobalt-deep rounded-none h-auto px-0 py-0 active:scale-100 dark:text-cobalt-soft",
      },
      size: {
        default: "h-9 gap-2 px-4 py-2",
        xs: "h-7 gap-1 px-2.5 py-1 text-[12.5px] [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 px-3 py-1 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-5 py-2.5 text-[15px]",
        icon: "size-9",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

interface ButtonExtraProps {
  pending?: boolean
}

function Button({
  className,
  variant = "default",
  size = "default",
  render,
  nativeButton,
  pending = false,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & ButtonExtraProps) {
  const resolvedNativeButton = nativeButton ?? render === undefined
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      render={render}
      nativeButton={resolvedNativeButton}
      disabled={pending || disabled}
      {...props}
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
