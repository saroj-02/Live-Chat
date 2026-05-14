"use client"

import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

import { motion, type HTMLMotionProps } from "framer-motion"

export function Skeleton({
  className,
  ...props
}: HTMLMotionProps<"div">) {
  return (
    <motion.div
      initial={{ opacity: 0.5 }}
      animate={{ opacity: [0.5, 0.8, 0.5] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      className={cn("rounded-md bg-[color:var(--border-color)]/20 shadow-inner overflow-hidden relative group", className)}
      {...props}
    >
      <motion.div 
        initial={{ x: "-100%" }}
        animate={{ x: "100%" }}
        transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent shadow-2xl"
      />
    </motion.div>
  )
}

export function ChatListItemSkeleton() {
  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl border border-transparent">
      <Skeleton className="h-12 w-12 rounded-2xl shrink-0" />
      <div className="flex-1 space-y-2 py-1">
        <div className="flex justify-between items-center">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-2 w-8 rounded-full opacity-50" />
        </div>
        <Skeleton className="h-3 w-48 rounded-full opacity-70" />
      </div>
    </div>
  )
}

export function MessageSkeleton({ isMe }: { isMe?: boolean }) {
  return (
    <div className={cn("flex items-end gap-3", { "flex-row-reverse": isMe })}>
      <Skeleton className="w-8 h-8 rounded-xl shrink-0" />
      <div className={cn("flex flex-col gap-1.5", { "items-end": isMe })}>
        <Skeleton className={cn("h-10 w-48 rounded-2xl", isMe ? "rounded-br-none" : "rounded-bl-none")} />
        <Skeleton className="h-2 w-12 rounded-full opacity-50" />
      </div>
    </div>
  )
}
