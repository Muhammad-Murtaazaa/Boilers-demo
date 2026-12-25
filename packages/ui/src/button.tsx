import * as React from "react";
import { cn } from "./utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg" | "icon";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading, disabled, children, ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium rounded-[var(--radius-control)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--focus)] focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]";

    // Solid brand colours (not gradients / var-only stops): the previous
    // gradient primary rendered near-white on the light theme, making e.g.
    // "Add Boiler" effectively invisible.
    const variantStyles = {
      primary: "bg-[#FF6600] hover:bg-[#e55c00] text-white font-bold shadow-sm border border-[#FF6600]",
      secondary: "bg-orange-50 text-[#FF6600] border border-orange-200 hover:bg-[#FF6600] hover:text-white",
      outline: "border border-gray-300 bg-white text-gray-900 hover:bg-gray-50 hover:border-[#FF6600]",
      danger: "bg-red-600 hover:bg-red-700 text-white font-bold shadow-sm border border-red-600",
      ghost: "text-gray-900 hover:bg-gray-100 hover:text-[#FF6600]",
    };

    const sizeStyles = {
      sm: "h-8 px-3 text-xs gap-1.5",
      md: "h-11 min-h-[44px] px-4 text-sm gap-2",
      lg: "h-12 px-6 text-base gap-2.5",
      icon: "h-10 w-10 p-0",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        {...props}
      >
        {isLoading ? (
          <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : null}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
