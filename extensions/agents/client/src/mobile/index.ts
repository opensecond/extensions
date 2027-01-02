// Manifest constants & factory
export {
  AGENTS_MOBILE_ACTIVATION_EVENTS,
  AGENTS_MOBILE_ROUTES,
  AGENTS_MOBILE_ROUTE_IDS,
  AGENTS_MOBILE_UI_SLOTS,
  createAgentsMobileManifest,
  type AgentsMobileRouteId,
} from "../manifest.js";

// Host & UI kit types + context provider
export {
  AgentsMobileHostProvider,
  resolveAgentsMobileHost,
  resolveAgentsMobileTheme,
  triggerAgentsAlert,
  triggerAgentsHaptic,
  useAgentsMobileHost,
  useAgentsReducedMotion,
  useAgentsSafeAreaInsets,
  useAgentsWindowDimensions,
  useOptionalAgentsMobileHost,
  type AgentsChatTeammateContext,
  type AgentsMobileAccessibilityActionEvent,
  type AgentsMobileColors,
  type AgentsMobileConfirmRequest,
  type AgentsMobileFlatListProps,
  type AgentsMobileHost,
  type AgentsMobileLayoutEvent,
  type AgentsMobileNavigation,
  type AgentsMobilePressEvent,
  type AgentsMobileRadii,
  type AgentsMobileSafeAreaInsets,
  type AgentsMobileSegmentedOption,
  type AgentsMobileSheetRightAction,
  type AgentsMobileSpacing,
  type AgentsMobileStyleProp,
  type AgentsMobileSvgCircleProps,
  type AgentsMobileSvgClipPathProps,
  type AgentsMobileSvgEllipseProps,
  type AgentsMobileSvgGProps,
  type AgentsMobileSvgLinearGradientProps,
  type AgentsMobileSvgPathProps,
  type AgentsMobileSvgProps,
  type AgentsMobileSvgRadialGradientProps,
  type AgentsMobileSvgRectProps,
  type AgentsMobileSvgStopProps,
  type AgentsMobileTextStyle,
  type AgentsMobileTheme,
  type AgentsMobileTypography,
  type AgentsMobileUiKit,
  type AgentsMobileViewStyle,
  type AgentsMobileWarmPalette,
  type AgentsOpenRoomOptions,
  type ResolvedAgentsMobileHost,
  type ResolvedAgentsMobileTheme,
  type ShareProviderToSpaceInput,
} from "./types.js";

// Pure mobile models
export {
  CONFIGURABLE_KINDS,
  FIXED_CORE_KINDS,
  buildOrgTree,
  isFixedCoreKind,
  kindName,
  policyTarget,
  removeAgentRequester,
  requestersForAgent,
  setPolicyMode,
  togglePolicyApprover,
  upsertAgentRequester,
  type OrgTreeNode,
  type PolicyTarget,
} from "./model.js";

export {
  ESCALATION_OPTIONS,
  LIMIT_PRESETS,
  NOTIFICATION_OPTIONS,
  availabilityLabel,
  brakeLabel,
  defaultJoinOptions,
  formatMonthlyLimitSummary,
  formatUsdFromCents,
  modeBadgeLabel,
  modeDescription,
  notificationLabel,
} from "./agentInfoModel.js";

export {
  ROLE_COPY,
  THINKING_OPTION_ID,
  brandForDriver,
  buildRoleBrainWrite,
  engineNameForDriver,
  formatModelName,
  groupPickerEngines,
  parseRoleSelection,
  splitModelLevel,
  thinkingChoicesForModel,
  thinkingLabelFor,
  type AgentBrandId,
  type AgentModelRole,
  type EngineGroup,
  type EngineGroupModel,
  type RoleSummary,
  type ThinkingChoice,
} from "./agentModels.js";

export {
  AUTO_STOP_COPY,
  DIAL_FEEL,
  DIAL_PROVIDERS,
  DIAL_PROVIDER_LABEL,
  accountKey,
  accountsPermittedInSpace,
  buildDialBrainWrite,
  buildSpaceAccountView,
  deriveDialStateFromBrain,
  dialProviderForDriver,
  driverForDialProvider,
  formatBrainSummaryForRow,
  formatResetClock,
  formatRoomLeft,
  friendlyAccountName,
  instanceMatchesProvider,
  providerHasAccountInSpace,
  providerHasAccountsInSpaces,
  resolveDialCatalog,
  upsertPreferredAccount,
  type BuildDialBrainWriteInput,
  type BuildSpaceAccountViewInput,
  type DialAccountInfo,
  type DialProvider,
  type DialState,
  type ResolvedDialCatalog,
  type ShareableAccountOption,
  type SpaceAccountGroup,
  type SpaceAccountView,
  type SpaceDescriptor,
  type StuckProviderState,
} from "./modelPickerDial.js";

export {
  MONTHLY_LIMIT_PRESETS,
  PERSONAL_SPACE_ID,
  adjustTeammateContext,
  adjustTeammatePrompt,
  agentDmRoomId,
  approvalsSummary,
  avatarTileBg,
  calmStatus,
  chiefOfStaffOf,
  formatCompactUsd,
  groupTeammatesBySpace,
  humanRoleSummary,
  monthlyLimitSummary,
  newTeammateContext,
  newTeammatePrompt,
  resolveAgentSpaceId,
  spaceNameOf,
  teammateSlugFromName,
  userSpaces,
  type CalmStatus,
  type ChatTeammateContext,
  type ChiefOfStaff,
  type SpaceTeammateGroup,
} from "./spaceTeammates.js";

export {
  FSI,
  NBSP,
  PDI,
  RTL_RE,
  applyMentionTextChange,
  extractActiveMentionQuery,
  extractMentions,
  filterMentionCandidates,
  findMentionSpans,
  formatMentionToken,
  handleOf,
  insertMention,
  isRtlText,
  maskCodeSpans,
  mentionAt,
  mentionCandidates,
  mentionDirection,
  normalizeMentionKey,
  prepareMentionTextForSend,
  removeMentionHandle,
  replyingTo,
  snapSelectionOutsideMentions,
  stripMentionMarks,
  tidyMentionText,
  trailingMentionToken,
  wireMentionToken,
  type ActiveMentionQuery,
  type FormatMentionTokenOptions,
  type MentionCandidate,
  type MentionSpan,
  type MentionTagEntry,
} from "./mentions.js";

export {
  HELPER_GLYPHS,
  USER_TURN_GAP,
  approvalNeedsFullReview,
  formatWorkedFor,
  helperHueColor,
  helperIdentity,
  helperStatusWord,
  needsYouCardSurface,
  phaseWord,
  recapLabel,
  roomApprovalAsk,
  userBubbleSurface,
  waitsOnYou,
  workedDurationMs,
  type HelperGlyph,
} from "./agentSurfaces.js";

export {
  MAIN_AGENT_ID,
  OWN_LIVE_KEY,
  agentInitial,
  liveAgentKey,
  liveAgentLabel,
  liveRowText,
  workingAgentsAnywhere,
  workingFirst,
  workingRosterIds,
  type LiveAgentLabel,
  type LiveAgentNames,
} from "./liveAgents.js";

export { TEAMMATE_IMPORT_PATH, TEAMMATE_LINK_SCHEME, teammateImportSlug, teammateLinkFor, teammateSlug } from "./teammateLink.js";

// Host-decoupled Mobile components & screens
export {
  CAST_MIDDLE,
  CAST_STYLES,
  CastFace,
  FACE_SIDE,
  TeammateAvatar,
  castLabel,
  castRoleFor,
  facePlacement,
  type CastFaceProps,
  type CastRole,
  type CastState,
  type FaceInk,
  type TeammateAvatarProps,
} from "./TeammateAvatar.js";

export {
  AgentMentionChip,
  MENTION_CHIP_PALETTE,
  MENTION_TAG_COLORS,
  MentionAvatar,
  mentionInitials,
  mentionTagColor,
  type AgentMentionChipProps,
  type MentionAvatarProps,
  type MentionChipRole,
  type MentionChipSize,
  type MentionMeta,
  type MentionPaletteEntry,
  type MentionPresence,
  type MentionToneTokens,
} from "./AgentMentionChip.js";

export { LivingHairBot, hairBotPalette, type LivingHairBotProps } from "./LivingHairBot.js";

export {
  HATCH_SUGGESTION_CHIPS,
  HatchBotSheet,
  parseBotHatchedBlock,
  type BotHatchedBlockData,
  type HatchBotSheetProps,
} from "./HatchBotSheet.js";

export { MentionList, type MentionListProps } from "./MentionList.js";

export {
  ActivityRing,
  AgentEmblem,
  HelperChip,
  LiveMark,
  OverflowFace,
  PhaseWord,
  StackedFace,
  TypingDots,
  initialsStyle,
} from "./AgentMarks.js";

export { DelegationGroupCard, type DelegationGroupCardProps } from "./DelegationGroupCard.js";

export { ImportTeammateScreen, type ImportTeammateScreenProps } from "./ImportTeammateScreen.js";

export { QuickToDeepDial, type QuickToDeepDialProps } from "./QuickToDeepDial.js";

export { RoleModelPickerContent, RoleModelPickerSheet, type RoleModelPickerSheetProps } from "./RoleModelPickerSheet.js";

export { ProviderAccountSheet, ProviderAccountSheetContent, type ProviderAccountSheetProps } from "./ProviderAccountSheet.js";

export {
  AgentModelsSection,
  AgentModelsSectionView,
  type AgentModelsSectionProps,
  type AgentModelsSectionViewProps,
} from "./AgentModelsSection.js";

export {
  AgentConfigSheet,
  AgentConfigSheetContent,
  type AgentConfigSheetProps,
  type AgentConfigSheetViewProps,
} from "./AgentConfigSheet.js";

export {
  NewTeammateSheet,
  NewTeammateSheetContent,
  type NewTeammateSheetContentProps,
  type NewTeammateSheetProps,
} from "./NewTeammateSheet.js";

export {
  AdvancedTeammateSheet,
  ApprovalsSheet,
  MonthlyLimitSheet,
  type AdvancedTeammateSheetProps,
  type ApprovalsSheetProps,
  type MonthlyLimitSheetProps,
} from "./TeammateSecondarySheets.js";

export {
  FloatingNewTeammateBar,
  SpaceTeammatesContent,
  SpaceTeammatesView,
  type SpaceTeammatesContentProps,
  type SpaceTeammatesViewProps,
} from "./SpaceTeammatesView.js";

export { AgentsScreen, type AgentsScreenProps } from "./AgentsScreen.js";

export {
  AgentDetailScreen,
  TeammateProfileContent,
  type AgentDetailScreenProps,
  type TeammateProfileContentProps,
} from "./AgentDetailScreen.js";

export { AgentInfoContent, AgentInfoScreen, type AgentInfoContentProps, type AgentInfoScreenProps } from "./AgentInfoScreen.js";

export {
  AgentThinkingContent,
  AgentThinkingScreen,
  type AgentThinkingContentProps,
  type AgentThinkingScreenProps,
} from "./AgentThinkingScreen.js";
