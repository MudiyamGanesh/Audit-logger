"use client"

import * as React from "react"
import { Bell, X } from "lucide-react"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface NotificationItem {
  id: string
  user: string
  avatarUrl?: string | null
  message: string
  time: string
  actionPath?: string
  read?: boolean
  severity?: string
  title?: string
  timestamp?: string
}

export interface NotificationsProps {
  items?: NotificationItem[]
  unreadCount?: number
  onClearAll?: () => void
  onItemClick?: (item: NotificationItem) => void
}

export default function AvatarNotifications({
  items,
  unreadCount,
  onClearAll,
  onItemClick
}: NotificationsProps) {
  const [notifications, setNotifications] = React.useState<NotificationItem[]>(items || [])

  React.useEffect(() => {
    if (items) {
      setNotifications(items)
    }
  }, [items])

  const clearAll = () => {
    setNotifications([])
    if (onClearAll) {
      onClearAll()
    }
  }

  const hasNotifications = notifications.length > 0
  const hasUnread = typeof unreadCount === 'number' ? unreadCount > 0 : notifications.some((n) => !n.read)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label="View notifications"
          className="relative inline-flex items-center justify-center rounded-btn p-2 text-light-text-secondary hover:text-light-text-primary dark:text-dark-text-secondary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 focus:outline-none transition-colors"
        >
          <Bell className="h-4 w-4" />
          {/* Status dot - only shown when there are active/unread notifications */}
          {hasUnread && (
            <span
              className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-light-surface-1 dark:border-dark-surface-1 bg-brand-accent"
            />
          )}
        </button>
      </PopoverTrigger>
      {/* Align popover to the center of the icon */}
      <PopoverContent
        className="w-80 p-0 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-2 shadow-dark-elevation-2"
        side="bottom"
        align="end"
      >
        <div className="max-h-80 overflow-y-auto">
          <div className="flex justify-between items-center px-4 py-2.5 border-b border-light-border dark:border-dark-border">
            <h2 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
              Notifications
            </h2>
            {hasNotifications && (
              <Button
                variant="ghost"
                size="icon"
                onClick={clearAll}
                className="h-6 w-6 rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-4 text-xs text-light-text-muted dark:text-dark-text-muted text-center">
              No messages
            </div>
          ) : (
            <ul className="divide-y divide-light-border dark:divide-dark-border">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  onClick={() => onItemClick && onItemClick(item)}
                  className={cn(
                    "flex items-center gap-3 p-3 hover:bg-light-surface-2/60 dark:hover:bg-dark-surface-3/60 transition-colors cursor-pointer",
                    !item.read && "bg-brand-accent/[0.04] dark:bg-brand-accent/[0.06]"
                  )}
                >
                  <Avatar className="h-8 w-8 rounded-btn shrink-0">
                    {item.avatarUrl ? (
                      <AvatarImage src={item.avatarUrl} alt={item.user} />
                    ) : (
                      <AvatarFallback className="bg-dark-accent-subtle text-brand-accent font-mono text-xs">
                        {(item.user || 'S')[0]}
                      </AvatarFallback>
                    )}
                  </Avatar>
                  <div className="flex flex-col text-xs min-w-0 flex-1">
                    <span className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
                      {item.user}
                    </span>
                    <span className="text-light-text-muted dark:text-dark-text-muted text-[11px] truncate">
                      {item.message}
                    </span>
                  </div>
                  <span className="ml-auto text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted tabular-nums shrink-0">
                    {item.time}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
