/**
 * What a plugin's script may import from the app, so that both use the same copy. The names are
 * `plugin-sdk/shared.json`, which the build kit reads; a test holds the two alike. An app shares
 * more of its own with `share`.
 */
import * as ApiClient from "@workspace/api-client"
import * as AppShellApi from "@workspace/app-shell/api"
import * as AppShellApp from "@workspace/app-shell/app"
import * as AppShellAuthProvider from "@workspace/app-shell/auth-provider"
import * as AppShellCapabilitiesProvider from "@workspace/app-shell/capabilities-provider"
import * as AppShellFeatures from "@workspace/app-shell/features"
import * as AppShellLibAppearance from "@workspace/app-shell/lib/appearance"
import * as AppShellLibFormat from "@workspace/app-shell/lib/format"
import * as AppShellLibTime from "@workspace/app-shell/lib/time"
import * as AppShellNav from "@workspace/app-shell/nav"
import * as AppShellShell from "@workspace/app-shell/shell"
import * as I18n from "@workspace/i18n"
import * as UiAlert from "@workspace/ui/components/alert"
import * as UiAlertDialog from "@workspace/ui/components/alert-dialog"
import * as UiAvatar from "@workspace/ui/components/avatar"
import * as UiBadge from "@workspace/ui/components/badge"
import * as UiBreadcrumb from "@workspace/ui/components/breadcrumb"
import * as UiButton from "@workspace/ui/components/button"
import * as UiCard from "@workspace/ui/components/card"
import * as UiCheckbox from "@workspace/ui/components/checkbox"
import * as UiCollapsible from "@workspace/ui/components/collapsible"
import * as UiCombobox from "@workspace/ui/components/combobox"
import * as UiDialog from "@workspace/ui/components/dialog"
import * as UiDropdownMenu from "@workspace/ui/components/dropdown-menu"
import * as UiEmpty from "@workspace/ui/components/empty"
import * as UiField from "@workspace/ui/components/field"
import * as UiHoverCard from "@workspace/ui/components/hover-card"
import * as UiInput from "@workspace/ui/components/input"
import * as UiInputGroup from "@workspace/ui/components/input-group"
import * as UiItem from "@workspace/ui/components/item"
import * as UiLabel from "@workspace/ui/components/label"
import * as UiNativeSelect from "@workspace/ui/components/native-select"
import * as UiPopover from "@workspace/ui/components/popover"
import * as UiProgress from "@workspace/ui/components/progress"
import * as UiRadioGroup from "@workspace/ui/components/radio-group"
import * as UiScrollArea from "@workspace/ui/components/scroll-area"
import * as UiSelect from "@workspace/ui/components/select"
import * as UiSeparator from "@workspace/ui/components/separator"
import * as UiSheet from "@workspace/ui/components/sheet"
import * as UiSidebar from "@workspace/ui/components/sidebar"
import * as UiSkeleton from "@workspace/ui/components/skeleton"
import * as UiSlider from "@workspace/ui/components/slider"
import * as UiSpinner from "@workspace/ui/components/spinner"
import * as UiSwitch from "@workspace/ui/components/switch"
import * as UiTable from "@workspace/ui/components/table"
import * as UiTabs from "@workspace/ui/components/tabs"
import * as UiTextarea from "@workspace/ui/components/textarea"
import * as UiToggle from "@workspace/ui/components/toggle"
import * as UiToggleGroup from "@workspace/ui/components/toggle-group"
import * as UiTooltip from "@workspace/ui/components/tooltip"
import * as UiLibUtils from "@workspace/ui/lib/utils"
import * as NextLink from "next/link"
import * as NextNavigation from "next/navigation"
import * as ReactI18next from "react-i18next"
import * as DndKitCore from "@dnd-kit/core"
import * as AppShellDashboardStatCard from "@workspace/app-shell/dashboard/stat-card"
import * as AssistantApi from "@workspace/assistant/api"
import * as AssistantChatStore from "@workspace/assistant/chat-store"
import * as AssistantPanelStore from "@workspace/assistant/panel-store"
import * as AssistantResults from "@workspace/assistant/results"
import * as AssistantUseModels from "@workspace/assistant/use-models"
import * as ChatElementsFileTree from "@workspace/chat/elements/file-tree"
import * as ChatElementsModelSelector from "@workspace/chat/elements/model-selector"
import * as FlowCanvas from "@workspace/flow/canvas"
import * as FlowChoiceEdge from "@workspace/flow/choice-edge"
import * as FlowConnect from "@workspace/flow/connect"
import * as FlowGroupBox from "@workspace/flow/group-box"
import * as FlowNodeFrame from "@workspace/flow/node-frame"
import * as FlowNodePicker from "@workspace/flow/node-picker"
import * as FlowNodeWheel from "@workspace/flow/node-wheel"
import * as FlowNoteCard from "@workspace/flow/note-card"
import * as FlowRerouteCard from "@workspace/flow/reroute-card"
import * as FlowShortcuts from "@workspace/flow/shortcuts"
import * as FlowToolbar from "@workspace/flow/toolbar"
import * as FlowTyped from "@workspace/flow/typed"
import * as FlowUseFileDrop from "@workspace/flow/use-file-drop"
import * as FlowUseHistory from "@workspace/flow/use-history"
import * as FlowUseKeys from "@workspace/flow/use-keys"
import * as PluginSdkHost from "@workspace/plugin-sdk/host"
import * as UiComponentsCodeBlock from "@workspace/ui/components/code-block"
import * as ViewerGlbView from "@workspace/viewer/glb-view"
import * as ViewerThreeView from "@workspace/viewer/three-view"
import * as XyflowReact from "@xyflow/react"
import * as NextDynamic from "next/dynamic"
import * as ReactMarkdown from "react-markdown"

import { share } from "@workspace/plugin-sdk/shared"

const SHARED = {
  "@dnd-kit/core": DndKitCore,
  "@workspace/api-client": ApiClient,
  "@workspace/app-shell/api": AppShellApi,
  "@workspace/app-shell/app": AppShellApp,
  "@workspace/app-shell/auth-provider": AppShellAuthProvider,
  "@workspace/app-shell/capabilities-provider": AppShellCapabilitiesProvider,
  "@workspace/app-shell/dashboard/stat-card": AppShellDashboardStatCard,
  "@workspace/app-shell/features": AppShellFeatures,
  "@workspace/app-shell/lib/appearance": AppShellLibAppearance,
  "@workspace/app-shell/lib/format": AppShellLibFormat,
  "@workspace/app-shell/lib/time": AppShellLibTime,
  "@workspace/app-shell/nav": AppShellNav,
  "@workspace/app-shell/shell": AppShellShell,
  "@workspace/assistant/api": AssistantApi,
  "@workspace/assistant/chat-store": AssistantChatStore,
  "@workspace/assistant/panel-store": AssistantPanelStore,
  "@workspace/assistant/results": AssistantResults,
  "@workspace/assistant/use-models": AssistantUseModels,
  "@workspace/chat/elements/file-tree": ChatElementsFileTree,
  "@workspace/chat/elements/model-selector": ChatElementsModelSelector,
  "@workspace/flow/canvas": FlowCanvas,
  "@workspace/flow/choice-edge": FlowChoiceEdge,
  "@workspace/flow/connect": FlowConnect,
  "@workspace/flow/group-box": FlowGroupBox,
  "@workspace/flow/node-frame": FlowNodeFrame,
  "@workspace/flow/node-picker": FlowNodePicker,
  "@workspace/flow/node-wheel": FlowNodeWheel,
  "@workspace/flow/note-card": FlowNoteCard,
  "@workspace/flow/reroute-card": FlowRerouteCard,
  "@workspace/flow/shortcuts": FlowShortcuts,
  "@workspace/flow/toolbar": FlowToolbar,
  "@workspace/flow/typed": FlowTyped,
  "@workspace/flow/use-file-drop": FlowUseFileDrop,
  "@workspace/flow/use-history": FlowUseHistory,
  "@workspace/flow/use-keys": FlowUseKeys,
  "@workspace/i18n": I18n,
  "@workspace/plugin-sdk/host": PluginSdkHost,
  "@workspace/ui/components/alert": UiAlert,
  "@workspace/ui/components/alert-dialog": UiAlertDialog,
  "@workspace/ui/components/avatar": UiAvatar,
  "@workspace/ui/components/badge": UiBadge,
  "@workspace/ui/components/breadcrumb": UiBreadcrumb,
  "@workspace/ui/components/button": UiButton,
  "@workspace/ui/components/card": UiCard,
  "@workspace/ui/components/checkbox": UiCheckbox,
  "@workspace/ui/components/code-block": UiComponentsCodeBlock,
  "@workspace/ui/components/collapsible": UiCollapsible,
  "@workspace/ui/components/combobox": UiCombobox,
  "@workspace/ui/components/dialog": UiDialog,
  "@workspace/ui/components/dropdown-menu": UiDropdownMenu,
  "@workspace/ui/components/empty": UiEmpty,
  "@workspace/ui/components/field": UiField,
  "@workspace/ui/components/hover-card": UiHoverCard,
  "@workspace/ui/components/input": UiInput,
  "@workspace/ui/components/input-group": UiInputGroup,
  "@workspace/ui/components/item": UiItem,
  "@workspace/ui/components/label": UiLabel,
  "@workspace/ui/components/native-select": UiNativeSelect,
  "@workspace/ui/components/popover": UiPopover,
  "@workspace/ui/components/progress": UiProgress,
  "@workspace/ui/components/radio-group": UiRadioGroup,
  "@workspace/ui/components/scroll-area": UiScrollArea,
  "@workspace/ui/components/select": UiSelect,
  "@workspace/ui/components/separator": UiSeparator,
  "@workspace/ui/components/sheet": UiSheet,
  "@workspace/ui/components/sidebar": UiSidebar,
  "@workspace/ui/components/skeleton": UiSkeleton,
  "@workspace/ui/components/slider": UiSlider,
  "@workspace/ui/components/spinner": UiSpinner,
  "@workspace/ui/components/switch": UiSwitch,
  "@workspace/ui/components/table": UiTable,
  "@workspace/ui/components/tabs": UiTabs,
  "@workspace/ui/components/textarea": UiTextarea,
  "@workspace/ui/components/toggle": UiToggle,
  "@workspace/ui/components/toggle-group": UiToggleGroup,
  "@workspace/ui/components/tooltip": UiTooltip,
  "@workspace/ui/lib/utils": UiLibUtils,
  "@workspace/viewer/glb-view": ViewerGlbView,
  "@workspace/viewer/three-view": ViewerThreeView,
  "@xyflow/react": XyflowReact,
  "next/dynamic": NextDynamic,
  "next/link": NextLink,
  "next/navigation": NextNavigation,
  "react-i18next": ReactI18next,
  "react-markdown": ReactMarkdown,
}

for (const [name, module] of Object.entries(SHARED)) share(name, module)
