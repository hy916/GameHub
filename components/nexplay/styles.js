import { StyleSheet } from "react-native";

import { palette, radius, shadow } from "../../constants/appleTheme";

/**
 * Main app styles — Apple Liquid Glass language.
 * Open canvas (#f5f5f7) · white grouped panels · hairlines · one accent (#0071e3)
 * Standard 400/500/600/700 weights · system font · concentric radii.
 */
const styles = StyleSheet.create({
  /* ---------------------------------------------------------------- */
  /* Shell                                                             */
  /* ---------------------------------------------------------------- */
  desktopStage: {
    flex: 1,
    backgroundColor: palette.bg,
    alignItems: "center",
  },
  shell: {
    flex: 1,
    width: "100%",
    backgroundColor: palette.bg,
    overflow: "hidden",
  },
  shellTablet: {
    marginVertical: 14,
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.hairline,
  },
  screenHost: {
    flex: 1,
    overflow: "hidden",
  },
  tabScreenHost: {
    flex: 1,
    overflow: "hidden",
  },
  tabScreenHostHidden: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  tabPane: {
    ...StyleSheet.absoluteFillObject,
  },
  tabPaneHidden: {
    display: "none",
  },
  background: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  safe: {
    flex: 1,
  },
  safeTight: {
    paddingBottom: 0,
  },

  /* ---------------------------------------------------------------- */
  /* Typography — large title + grouped section headers                */
  /* ---------------------------------------------------------------- */
  largeTitleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingTop: 4,
    paddingBottom: 6,
    minHeight: 50,
  },
  largeTitleCopy: {
    flex: 1,
    paddingRight: 12,
  },
  largeTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: palette.text,
  },
  largeTitleSub: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400",
    color: palette.text2,
  },
  largeTitleRight: {
    paddingBottom: 4,
  },
  brandHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 4,
    minHeight: 52,
  },
  brandLogo: {
    width: 192,
    height: 47,
  },
  brandLogoTablet: {
    width: 232,
    height: 57,
  },

  /* ---------------------------------------------------------------- */
  /* Translucent chrome                                                */
  /* ---------------------------------------------------------------- */
  glassHairline: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.12)",
  },
  glassHairlineTop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.12)",
  },
  glassHairlineDark: {
    backgroundColor: palette.hairlineDark,
  },
  collapsedNavWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
  collapsedNavFill: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  collapsedNavBar: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  collapsedNavTitle: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.text,
  },
  screenNavWrap: {
    zIndex: 10,
  },
  screenNavBar: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  screenNavSide: {
    width: 64,
    flexDirection: "row",
    alignItems: "center",
  },
  screenNavSideRight: {
    justifyContent: "flex-end",
  },
  screenNavTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.text,
  },
  navIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  /* ---------------------------------------------------------------- */
  /* Buttons                                                           */
  /* ---------------------------------------------------------------- */
  primaryButton: {
    minHeight: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    backgroundColor: palette.accent,
    ...shadow.cta,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  secondaryButton: {
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: palette.surface,
    ...shadow.card,
  },
  secondaryButtonText: {
    color: palette.accent,
    fontSize: 17,
    fontWeight: "600",
  },

  /* ---------------------------------------------------------------- */
  /* Panels & list rows                                                */
  /* ---------------------------------------------------------------- */
  panel: {
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    overflow: "hidden",
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 56,
  },
  rowIconTile: {
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: {
    flex: 1,
    marginLeft: 12,
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: "400",
    letterSpacing: -0.2,
    color: palette.text,
  },
  rowSub: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: palette.text2,
  },
  rowValue: {
    fontSize: 15,
    color: palette.text2,
    fontVariant: ["tabular-nums"],
    marginRight: 2,
  },
  rowChevron: {
    marginLeft: 4,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairline,
  },

  /* ---------------------------------------------------------------- */
  /* Game card (library / collection)                                  */
  /* ---------------------------------------------------------------- */
  gameCard: {
    backgroundColor: palette.surface,
    borderRadius: radius.card,
    padding: 8,
    ...shadow.card,
  },
  gameCardImg: {
    width: "100%",
    borderRadius: 10,
    backgroundColor: palette.track,
  },
  gameCardBody: {
    paddingHorizontal: 2,
    paddingTop: 8,
    paddingBottom: 4,
  },
  gameCardTitle: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.text,
  },
  gameCardMeta: {
    marginTop: 2,
    fontSize: 12,
    color: palette.text3,
  },
  gameCardRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    gap: 3,
  },
  gameCardScore: {
    fontSize: 12,
    fontWeight: "600",
    color: palette.text2,
    fontVariant: ["tabular-nums"],
  },
  gameCardUsers: {
    fontSize: 11,
    color: palette.text3,
    marginLeft: 4,
    flexShrink: 1,
  },

  /* ---------------------------------------------------------------- */
  /* Home                                                              */
  /* ---------------------------------------------------------------- */
  homeScroll: {
    paddingTop: 2,
    paddingBottom: 132,
  },
  homeScrollTablet: {
    paddingBottom: 144,
  },
  homeGreetRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  homeGreetCopy: {
    flex: 1,
    marginLeft: 12,
  },
  homeGreetName: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.text,
  },
  homeGreetSub: {
    marginTop: 2,
    fontSize: 13,
    color: palette.text2,
  },
  wallet: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: 8,
  },
  walletPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(118, 118, 128, 0.12)",
  },
  walletText: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.textBody,
    fontVariant: ["tabular-nums"],
  },
  notifyButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
    ...shadow.card,
  },
  heroWrap: {
    marginTop: 14,
    borderRadius: radius.hero,
    ...shadow.card,
  },
  heroWrapTablet: {
    marginTop: 18,
  },
  hero: {
    height: 186,
    borderRadius: radius.hero,
    overflow: "hidden",
    backgroundColor: palette.track,
  },
  heroTablet: {
    height: 252,
  },
  heroSlide: {
    height: "100%",
  },
  heroBg: {
    ...StyleSheet.absoluteFillObject,
  },
  heroText: {
    position: "absolute",
    left: 18,
    right: 84,
    bottom: 16,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: "#ffffff",
  },
  heroTypeRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  heroChip: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  heroChipText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  heroDots: {
    position: "absolute",
    right: 16,
    bottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.5)",
  },
  heroDotOn: {
    width: 16,
    backgroundColor: "#ffffff",
  },
  quickPanel: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    marginTop: 14,
    paddingVertical: 4,
  },
  quickCell: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  quickDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: palette.hairline,
  },
  quickItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 6,
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.textBody,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 26,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.35,
    color: palette.text,
  },
  sectionActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 4,
    paddingLeft: 10,
  },
  sectionAction: {
    fontSize: 15,
    color: palette.accent,
  },
  hotStrip: {
    gap: 10,
    paddingTop: 2,
    paddingBottom: 4,
  },
  smallGame: {
    width: 128,
    backgroundColor: palette.surface,
    borderRadius: radius.card,
    padding: 6,
    ...shadow.card,
  },
  smallGameTablet: {
    width: 156,
  },
  smallGameImg: {
    width: "100%",
    height: 78,
    borderRadius: 12,
    backgroundColor: palette.track,
  },
  smallGameTitle: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: -0.1,
    color: palette.text,
    paddingHorizontal: 2,
    paddingTop: 7,
    paddingBottom: 4,
  },
  emptyGameStrip: {
    backgroundColor: palette.surface,
    borderRadius: radius.card,
    height: 96,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyGameText: {
    fontSize: 13,
    color: palette.text3,
  },

  /* ---------------------------------------------------------------- */
  /* Library                                                           */
  /* ---------------------------------------------------------------- */
  libraryScroll: {
    flex: 1,
  },
  libraryGrid: {
    paddingTop: 0,
    paddingBottom: 132,
  },
  libraryRow: {
    gap: 12,
    justifyContent: "flex-start",
    marginBottom: 12,
  },
  libraryHeader: {
    paddingBottom: 12,
  },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    borderRadius: 12,
    backgroundColor: "#e8e8ed",
    paddingHorizontal: 11,
    gap: 6,
    marginTop: 4,
  },
  searchInput: {
    flex: 1,
    height: 40,
    paddingVertical: 0,
    fontSize: 16,
    color: palette.text,
  },
  chipRow: {
    gap: 8,
    paddingTop: 12,
    paddingBottom: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: palette.track,
  },
  chipActive: {
    backgroundColor: palette.dark,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "500",
    color: palette.textBody,
  },
  chipTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  chipCount: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.text3,
    fontVariant: ["tabular-nums"],
  },
  chipCountActive: {
    color: "rgba(255, 255, 255, 0.62)",
  },
  libraryEmptyWrap: {
    alignItems: "center",
    paddingTop: 64,
    gap: 6,
  },
  libraryEmptyTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: palette.text,
  },
  libraryEmptyText: {
    fontSize: 14,
    color: palette.text2,
  },

  /* ---------------------------------------------------------------- */
  /* Profile                                                           */
  /* ---------------------------------------------------------------- */
  profileContent: {
    paddingTop: 2,
    paddingBottom: 132,
  },
  profilePanel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    padding: 16,
    marginTop: 6,
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  profileNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  profileName: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.35,
    color: palette.text,
    flexShrink: 1,
  },
  profileLevel: {
    marginTop: 3,
    fontSize: 13,
    color: palette.text2,
    fontVariant: ["tabular-nums"],
  },
  profileExpTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: palette.track,
    overflow: "hidden",
    marginTop: 8,
  },
  profileExpFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: palette.accent,
  },
  profileSignature: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: palette.text2,
  },
  themeCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 12,
  },
  themeCardCopy: {
    flex: 1,
  },
  themeCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  themeCardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.text,
  },
  themeCardSub: {
    marginTop: 3,
    fontSize: 12,
    color: palette.text2,
  },
  proBand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: palette.dark,
    borderRadius: radius.panel,
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginTop: 12,
  },
  proBandCopy: {
    flex: 1,
    marginRight: 12,
  },
  proTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  proTitle: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.onDark,
  },
  proExpire: {
    marginTop: 5,
    fontSize: 13,
    color: palette.onDark2,
    fontVariant: ["tabular-nums"],
  },
  proCta: {
    height: 36,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  proCtaText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  statsPanel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    paddingVertical: 16,
    marginTop: 12,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
    backgroundColor: palette.hairline,
  },
  statValue: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: palette.text,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    marginTop: 2,
    fontSize: 12,
    color: palette.text2,
  },
  profileGroup: {
    marginTop: 12,
  },

  /* ---------------------------------------------------------------- */
  /* Detail                                                            */
  /* ---------------------------------------------------------------- */
  detailScroll: {
    flex: 1,
  },
  detailContent: {
    paddingTop: 0,
    paddingBottom: 148,
  },
  detailHeroWrap: {
    height: 250,
    backgroundColor: palette.track,
  },
  detailHeroWrapTablet: {
    height: 330,
  },
  detailHeroImage: {
    width: "100%",
    height: "100%",
  },
  detailTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingTop: 6,
  },
  detailTitleCopy: {
    flex: 1,
    paddingRight: 12,
  },
  detailTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: palette.text,
  },
  detailTagRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  microTag: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.2,
    color: palette.accentLink,
    backgroundColor: "rgba(0, 113, 227, 0.08)",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    overflow: "hidden",
  },
  favoriteButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
    ...shadow.card,
  },
  detailStatsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 12,
  },
  detailScore: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.textBody,
    fontVariant: ["tabular-nums"],
  },
  detailDot: {
    fontSize: 13,
    color: palette.faint,
  },
  detailUsers: {
    fontSize: 13,
    color: palette.text2,
  },
  detailDesc: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 23,
    color: palette.textBody,
  },
  groupTitle: {
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 4,
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.1,
    color: palette.text2,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 62,
  },
  optionCopy: {
    flex: 1,
    marginLeft: 12,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "500",
    letterSpacing: -0.2,
    color: palette.text,
  },
  optionSub: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: palette.text2,
  },
  detailBottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  detailBottomInner: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  detailTop: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 21,
  },
  heroIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "rgba(255, 255, 255, 0.72)",
  },
  heroIconPress: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },

  /* ---------------------------------------------------------------- */
  /* Auth                                                              */
  /* ---------------------------------------------------------------- */
  authBackground: {
    flex: 1,
    backgroundColor: palette.canvas,
  },
  authSafe: {
    flex: 1,
  },
  authScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  authBrand: {
    alignItems: "center",
    marginBottom: 32,
  },
  authLogo: {
    width: 206,
    height: 50,
  },
  authHeadline: {
    marginTop: 8,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
    color: palette.text,
    textAlign: "center",
  },
  authSubline: {
    marginTop: 8,
    fontSize: 15,
    color: palette.text2,
    textAlign: "center",
  },
  authForm: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  authFieldLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: palette.text2,
    marginBottom: 8,
    marginLeft: 4,
  },
  authInput: {
    height: 52,
    borderRadius: 14,
    backgroundColor: palette.bg,
    paddingHorizontal: 16,
    fontSize: 17,
    letterSpacing: -0.2,
    color: palette.text,
  },
  authInputError: {
    backgroundColor: "rgba(255, 59, 48, 0.08)",
  },
  authErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    marginLeft: 4,
  },
  authErrorText: {
    fontSize: 13,
    color: palette.danger,
  },
  authPrimary: {
    marginTop: 16,
    width: "100%",
  },
  authDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 26,
    marginBottom: 18,
  },
  authDividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.1)",
  },
  authDividerText: {
    fontSize: 12,
    color: palette.text3,
  },
  authSocialRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
  },
  authSocial: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: palette.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  authConsentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 26,
  },
  authConsentToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  authCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: palette.faint,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.canvas,
  },
  authCheckOn: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  authConsentText: {
    fontSize: 13,
    color: palette.text2,
  },
  authLink: {
    fontSize: 13,
    color: palette.accent,
    paddingVertical: 4,
  },
  authHint: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 18,
    color: palette.text3,
    textAlign: "center",
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: palette.text,
    textAlign: "center",
    marginBottom: 6,
  },
  legalContent: {
    paddingBottom: 8,
  },
  legalBlock: {
    marginTop: 14,
  },
  legalSection: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.text,
    marginBottom: 4,
  },
  legalText: {
    fontSize: 15,
    lineHeight: 23,
    color: palette.textBody,
  },
  sheetDoneBtn: {
    marginTop: 14,
  },

  /* ---------------------------------------------------------------- */
  /* Collection                                                        */
  /* ---------------------------------------------------------------- */
  collectionScroll: {
    flex: 1,
  },
  collectionGrid: {
    paddingTop: 12,
    paddingBottom: 40,
  },

  /* ---------------------------------------------------------------- */
  /* Profile edit                                                      */
  /* ---------------------------------------------------------------- */
  editContent: {
    paddingTop: 18,
    paddingBottom: 40,
  },
  editAvatarWrap: {
    alignItems: "center",
    marginBottom: 20,
  },
  editAvatarBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: palette.accent,
    borderWidth: 2.5,
    borderColor: palette.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  editAvatarHint: {
    marginTop: 10,
    fontSize: 13,
    color: palette.text2,
  },
  formPanel: {
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    overflow: "hidden",
    marginTop: 12,
  },
  formBlock: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  formLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  formLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: palette.text2,
  },
  formCount: {
    fontSize: 12,
    color: palette.text3,
    fontVariant: ["tabular-nums"],
  },
  formInput: {
    marginTop: 4,
    paddingVertical: 6,
    paddingHorizontal: 0,
    fontSize: 17,
    color: palette.text,
  },
  formInputMulti: {
    minHeight: 76,
    textAlignVertical: "top",
  },
  formDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairline,
    marginLeft: 16,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: palette.fill,
    borderRadius: 10,
    padding: 2,
    marginTop: 10,
  },
  segmentItem: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  segmentItemActive: {
    backgroundColor: palette.surface,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: "500",
    color: palette.text2,
  },
  segmentTextActive: {
    color: palette.text,
    fontWeight: "600",
  },
  saveProfileButton: {
    marginTop: 20,
  },
  destructiveRow: {
    marginTop: 14,
    height: 52,
    borderRadius: radius.panel,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  destructiveText: {
    fontSize: 17,
    color: palette.danger,
  },

  /* ---------------------------------------------------------------- */
  /* Cloud account                                                     */
  /* ---------------------------------------------------------------- */
  cloudContent: {
    paddingTop: 14,
    paddingBottom: 40,
  },
  cloudHero: {
    alignItems: "center",
    marginBottom: 16,
  },
  cloudIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "rgba(0, 113, 227, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  cloudSubtitle: {
    marginTop: 12,
    paddingHorizontal: 10,
    fontSize: 15,
    lineHeight: 22,
    color: palette.text2,
    textAlign: "center",
  },
  cloudNotice: {
    backgroundColor: "rgba(0, 113, 227, 0.08)",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  cloudNoticeText: {
    fontSize: 13,
    lineHeight: 19,
    color: palette.accentLink,
    textAlign: "center",
  },
  cloudLogout: {
    height: 52,
    borderRadius: radius.panel,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  cloudLogoutText: {
    fontSize: 17,
    color: palette.danger,
  },
  cloudForm: {
    width: "100%",
  },
  cloudInputDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairline,
    marginLeft: 16,
  },
  cloudInput: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: palette.text,
  },
  cloudError: {
    marginTop: 10,
    marginLeft: 4,
    fontSize: 13,
    color: palette.danger,
  },
  cloudSubmit: {
    marginTop: 16,
  },
  cloudOfflineHint: {
    marginTop: 14,
    fontSize: 12,
    lineHeight: 18,
    color: palette.text3,
    textAlign: "center",
  },
  serverCard: {
    marginTop: 24,
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    padding: 16,
  },
  serverHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  serverTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: palette.text,
  },
  serverHint: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: palette.text2,
  },
  serverInput: {
    marginTop: 12,
    backgroundColor: palette.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: palette.text,
  },
  serverBtns: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  serverBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: palette.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  serverBtnText: {
    fontSize: 14,
    fontWeight: "500",
    color: palette.accent,
  },
  serverBtnGhost: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: palette.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  serverBtnGhostText: {
    fontSize: 14,
    fontWeight: "500",
    color: palette.text2,
  },
  serverMsg: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 17,
    color: palette.text2,
  },

  /* ---------------------------------------------------------------- */
  /* Ranking                                                           */
  /* ---------------------------------------------------------------- */
  rankListContent: {
    paddingTop: 12,
    paddingBottom: 16,
  },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    minHeight: 56,
  },
  rankRowMe: {
    backgroundColor: "rgba(0, 113, 227, 0.08)",
  },
  rankNo: {
    width: 28,
    fontSize: 17,
    fontWeight: "600",
    color: palette.text3,
    fontVariant: ["tabular-nums"],
  },
  rankAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: palette.track,
    marginRight: 12,
  },
  rankName: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: palette.text,
  },
  rankNameMe: {
    color: palette.accentLink,
    fontWeight: "600",
  },
  rankScore: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.textBody,
    fontVariant: ["tabular-nums"],
  },
  rankDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairline,
    marginLeft: 90,
  },
  rankEmpty: {
    alignItems: "center",
    paddingTop: 64,
    gap: 6,
  },
  myRankBar: {
    borderRadius: radius.panel,
    overflow: "hidden",
    backgroundColor: "rgba(245, 245, 247, 0.7)",
    marginBottom: 8,
  },
  myRankInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  myRankLabel: {
    fontSize: 12,
    color: palette.text2,
  },
  myRankValue: {
    marginTop: 1,
    fontSize: 17,
    fontWeight: "600",
    color: palette.text,
  },
  myRankScore: {
    fontSize: 17,
    fontWeight: "600",
    color: palette.text,
    fontVariant: ["tabular-nums"],
  },

  /* ---------------------------------------------------------------- */
  /* Result extras                                                     */
  /* ---------------------------------------------------------------- */
  rewardRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "rgba(118, 118, 128, 0.08)",
  },
  rewardItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  rewardText: {
    fontSize: 14,
    fontWeight: "500",
    color: palette.textBody,
  },

  /* ---------------------------------------------------------------- */
  /* Room                                                              */
  /* ---------------------------------------------------------------- */
  roomContent: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 8,
  },
  roomInfo: {
    alignItems: "center",
    marginTop: 4,
    marginBottom: 16,
  },
  roomCode: {
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: palette.text,
    fontVariant: ["tabular-nums"],
  },
  roomGameName: {
    marginTop: 4,
    fontSize: 13,
    color: palette.text2,
  },
  roomGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    paddingVertical: 8,
  },
  playerSlot: {
    width: "33.333%",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  playerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: palette.track,
    alignItems: "center",
    justifyContent: "center",
  },
  playerAvatarEmpty: {
    backgroundColor: palette.bg,
  },
  playerImg: {
    width: 48,
    height: 48,
  },
  playerName: {
    marginTop: 7,
    fontSize: 13,
    fontWeight: "500",
    color: palette.text,
  },
  playerRole: {
    marginTop: 2,
    fontSize: 11,
    color: palette.text3,
  },
  playerReady: {
    color: palette.accent,
    fontWeight: "500",
  },
  chatBar: {
    marginTop: 14,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "rgba(255, 255, 255, 0.6)",
  },
  chatBarInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    height: 44,
    gap: 8,
  },
  chatText: {
    flex: 1,
    fontSize: 14,
    color: palette.text2,
  },
  roomFooter: {
    flex: 1,
    justifyContent: "flex-end",
  },

  /* ---------------------------------------------------------------- */
  /* Battle                                                            */
  /* ---------------------------------------------------------------- */
  battleContent: {
    flex: 1,
    paddingTop: 10,
    paddingBottom: 16,
    justifyContent: "center",
    gap: 16,
  },
  battleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  battlePlayer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  battlePlayerRight: {
    justifyContent: "flex-end",
  },
  battlePlayerCopy: {
    marginLeft: 10,
    flexShrink: 1,
  },
  battlePlayerCopyRight: {
    marginLeft: 0,
    marginRight: 10,
    alignItems: "flex-end",
  },
  battleAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.track,
  },
  battleName: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.text,
  },
  battleScore: {
    fontSize: 12,
    color: palette.text2,
    fontVariant: ["tabular-nums"],
  },
  vsBlock: {
    alignItems: "center",
    paddingHorizontal: 10,
  },
  vsText: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: palette.text3,
  },
  battleTime: {
    marginTop: 2,
    fontSize: 12,
    color: palette.text2,
    fontVariant: ["tabular-nums"],
  },
  boardPanel: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
    borderRadius: radius.hero,
    padding: 18,
    ...shadow.card,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  battleAction: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(118, 118, 128, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  battleActionText: {
    fontSize: 15,
    fontWeight: "500",
    color: palette.text,
  },
  dangerAction: {},
  dangerText: {
    color: palette.danger,
    fontWeight: "600",
  },
  turnBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  turnText: {
    fontSize: 13,
    color: palette.text2,
  },
  winShortcut: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: palette.fill,
  },
  winShortcutText: {
    fontSize: 13,
    fontWeight: "500",
    color: palette.text2,
  },

  /* ---------------------------------------------------------------- */
  /* PRO                                                               */
  /* ---------------------------------------------------------------- */
  proScreen: {
    flex: 1,
    paddingTop: 14,
    paddingBottom: 16,
  },
  proHero: {
    backgroundColor: palette.dark,
    borderRadius: radius.hero,
    padding: 22,
  },
  proHeroTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  proHeroTitle: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: palette.onDark,
  },
  proHeroSub: {
    marginTop: 6,
    fontSize: 15,
    color: palette.onDark2,
  },
  plans: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  plan: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: radius.card,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  planActive: {
    borderColor: palette.accent,
  },
  hotBadge: {
    position: "absolute",
    top: -9,
    backgroundColor: palette.accent,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  hotBadgeText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },
  planName: {
    fontSize: 13,
    fontWeight: "500",
    color: palette.text2,
  },
  planPrice: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.5,
    color: palette.text,
    fontVariant: ["tabular-nums"],
  },
  planCheck: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  proScreenCta: {
    marginTop: 22,
  },
  proBackBtn: {
    marginTop: 14,
    alignSelf: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  proBackText: {
    fontSize: 15,
    fontWeight: "500",
    color: palette.accent,
  },

  /* ---------------------------------------------------------------- */
  /* Tab bar                                                           */
  /* ---------------------------------------------------------------- */
  tabBarHost: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  tabBarHairline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.12)",
  },
  tabBar: {
    flexDirection: "row",
    height: 50,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingTop: 4,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: "500",
    letterSpacing: 0.1,
    color: palette.text3,
  },
  tabActive: {
    color: palette.accent,
    fontWeight: "600",
  },

  /* ---------------------------------------------------------------- */
  /* Notice sheet                                                      */
  /* ---------------------------------------------------------------- */
  noticeContent: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 4,
  },
  noticeIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(0, 113, 227, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  noticeTitle: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: palette.text,
  },
  noticeText: {
    marginTop: 8,
    paddingHorizontal: 8,
    fontSize: 15,
    lineHeight: 22,
    color: palette.text2,
    textAlign: "center",
  },
  noticeDoneBtn: {
    marginTop: 18,
    alignSelf: "stretch",
  },

  gomoku: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarEdit: {
    position: "absolute",
    right: -2,
    bottom: -2,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.bg,
  },
});

export default styles;
