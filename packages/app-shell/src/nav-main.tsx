"use client"

import Link from "next/link"
import { PuzzleIcon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"

import type { NavItem } from "@workspace/app-shell/nav"
import { useNav } from "@workspace/app-shell/nav"
import { AREAS } from "@workspace/app-shell/features"
import { inAppArea, under } from "@workspace/app-shell/plugin-nav"
import { usePluginMenu } from "@workspace/plugin-sdk/host"
import { placed } from "@workspace/plugin-sdk/registry"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"

export function NavMain({
  items,
  isAdmin,
}: {
  items: NavItem[]
  isAdmin: boolean
}) {
  const pathname = usePathname()
  const { isActive } = useNav()
  const { t } = useTranslation("nav")
  const plugins = usePluginMenu().filter(
    (e) => (isAdmin || !e.adminOnly) && inAppArea(e)
  )
  return [undefined, ...AREAS].map((area) => {
    const inArea = items.filter((item) => item.area === area)
    const added = plugins.filter((e) => e.area === area)
    if (!inArea.length && !added.length) return null
    return (
      <SidebarGroup key={area ?? "top"}>
        {area ? (
          <SidebarGroupLabel>{t(`areas.${area}`)}</SidebarGroupLabel>
        ) : null}
        <SidebarGroupContent className="flex flex-col gap-2">
          <SidebarMenu>
            {placed(inArea, added).map((item) => {
              if ("titleKey" in item)
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton
                      tooltip={t(item.titleKey)}
                      isActive={isActive(item, pathname)}
                      render={<Link href={item.url} />}
                    >
                      <item.icon />
                      <span>{t(item.titleKey)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              const Icon = item.icon ?? PuzzleIcon
              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={under(item.url, pathname)}
                    // Next has nothing to fetch ahead for an address a plugin draws.
                    render={<Link href={item.url} prefetch={false} />}
                  >
                    <Icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    )
  })
}
