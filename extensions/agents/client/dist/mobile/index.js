// Manifest constants & factory
export { AGENTS_MOBILE_ACTIVATION_EVENTS, AGENTS_MOBILE_ROUTES, AGENTS_MOBILE_ROUTE_IDS, AGENTS_MOBILE_UI_SLOTS, createAgentsMobileManifest, } from "../manifest.js";
// Host & UI kit types + context provider
export { AgentsMobileHostProvider, resolveAgentsMobileHost, resolveAgentsMobileTheme, triggerAgentsAlert, triggerAgentsHaptic, useAgentsMobileHost, useAgentsReducedMotion, useAgentsSafeAreaInsets, useAgentsWindowDimensions, useOptionalAgentsMobileHost, } from "./types.js";
// Pure mobile models
export { CONFIGURABLE_KINDS, FIXED_CORE_KINDS, buildOrgTree, isFixedCoreKind, kindName, policyTarget, removeAgentRequester, requestersForAgent, setPolicyMode, togglePolicyApprover, upsertAgentRequester, } from "./model.js";
export { ESCALATION_OPTIONS, LIMIT_PRESETS, NOTIFICATION_OPTIONS, availabilityLabel, brakeLabel, defaultJoinOptions, formatMonthlyLimitSummary, formatUsdFromCents, modeBadgeLabel, modeDescription, notificationLabel, } from "./agentInfoModel.js";
export { ROLE_COPY, THINKING_OPTION_ID, brandForDriver, buildRoleBrainWrite, engineNameForDriver, formatModelName, groupPickerEngines, parseRoleSelection, splitModelLevel, thinkingChoicesForModel, thinkingLabelFor, } from "./agentModels.js";
export { AUTO_STOP_COPY, DIAL_FEEL, DIAL_PROVIDERS, DIAL_PROVIDER_LABEL, accountKey, accountsPermittedInSpace, buildDialBrainWrite, buildSpaceAccountView, deriveDialStateFromBrain, dialProviderForDriver, driverForDialProvider, formatBrainSummaryForRow, formatResetClock, formatRoomLeft, friendlyAccountName, instanceMatchesProvider, providerHasAccountInSpace, providerHasAccountsInSpaces, resolveDialCatalog, upsertPreferredAccount, } from "./modelPickerDial.js";
export { MONTHLY_LIMIT_PRESETS, PERSONAL_SPACE_ID, adjustTeammateContext, adjustTeammatePrompt, agentDmRoomId, approvalsSummary, avatarTileBg, calmStatus, chiefOfStaffOf, formatCompactUsd, groupTeammatesBySpace, humanRoleSummary, monthlyLimitSummary, newTeammateContext, newTeammatePrompt, resolveAgentSpaceId, spaceNameOf, teammateSlugFromName, userSpaces, } from "./spaceTeammates.js";
export { FSI, NBSP, PDI, RTL_RE, applyMentionTextChange, extractActiveMentionQuery, extractMentions, filterMentionCandidates, findMentionSpans, formatMentionToken, handleOf, insertMention, isRtlText, maskCodeSpans, mentionAt, mentionCandidates, mentionDirection, normalizeMentionKey, prepareMentionTextForSend, removeMentionHandle, replyingTo, snapSelectionOutsideMentions, stripMentionMarks, tidyMentionText, trailingMentionToken, wireMentionToken, } from "./mentions.js";
export { HELPER_GLYPHS, USER_TURN_GAP, approvalNeedsFullReview, formatWorkedFor, helperHueColor, helperIdentity, helperStatusWord, needsYouCardSurface, phaseWord, recapLabel, roomApprovalAsk, userBubbleSurface, waitsOnYou, workedDurationMs, } from "./agentSurfaces.js";
export { MAIN_AGENT_ID, OWN_LIVE_KEY, agentInitial, liveAgentKey, liveAgentLabel, liveRowText, workingAgentsAnywhere, workingFirst, workingRosterIds, } from "./liveAgents.js";
export { TEAMMATE_IMPORT_PATH, TEAMMATE_LINK_SCHEME, teammateImportSlug, teammateLinkFor, teammateSlug } from "./teammateLink.js";
// Host-decoupled Mobile components & screens
export { CAST_MIDDLE, CAST_STYLES, CastFace, FACE_SIDE, TeammateAvatar, castLabel, castRoleFor, facePlacement, } from "./TeammateAvatar.js";
export { AgentMentionChip, MENTION_CHIP_PALETTE, MENTION_TAG_COLORS, MentionAvatar, mentionInitials, mentionTagColor, } from "./AgentMentionChip.js";
export { LivingHairBot, hairBotPalette } from "./LivingHairBot.js";
export { HATCH_SUGGESTION_CHIPS, HatchBotSheet, parseBotHatchedBlock, } from "./HatchBotSheet.js";
export { MentionList } from "./MentionList.js";
export { ActivityRing, AgentEmblem, HelperChip, LiveMark, OverflowFace, PhaseWord, StackedFace, TypingDots, initialsStyle, } from "./AgentMarks.js";
export { DelegationGroupCard } from "./DelegationGroupCard.js";
export { ImportTeammateScreen } from "./ImportTeammateScreen.js";
export { QuickToDeepDial } from "./QuickToDeepDial.js";
export { RoleModelPickerContent, RoleModelPickerSheet } from "./RoleModelPickerSheet.js";
export { ProviderAccountSheet, ProviderAccountSheetContent } from "./ProviderAccountSheet.js";
export { AgentModelsSection, AgentModelsSectionView, } from "./AgentModelsSection.js";
export { AgentConfigSheet, AgentConfigSheetContent, } from "./AgentConfigSheet.js";
export { NewTeammateSheet, NewTeammateSheetContent, } from "./NewTeammateSheet.js";
export { AdvancedTeammateSheet, ApprovalsSheet, MonthlyLimitSheet, } from "./TeammateSecondarySheets.js";
export { FloatingNewTeammateBar, SpaceTeammatesContent, SpaceTeammatesView, } from "./SpaceTeammatesView.js";
export { AgentsScreen } from "./AgentsScreen.js";
export { AgentDetailScreen, TeammateProfileContent, } from "./AgentDetailScreen.js";
export { AgentInfoContent, AgentInfoScreen } from "./AgentInfoScreen.js";
export { AgentThinkingContent, AgentThinkingScreen, } from "./AgentThinkingScreen.js";
