export type Language = 'zh' | 'en'

export interface Translations {
  rehearsal: {
    gross: string
    fee: string
    registered: string
    delay: string
    timeline: string
    change_account: string
    chargeback: string
    processing: string
    mismatch: string
    not_debited: string
    state_closed: string
    lookup: string
    account: string
    title: string
    intro: string
    mode: string
    solo: string
    dual: string
    create: string
    refresh: string
    denied: string
    unconfirmed: string
    independent: string
    conflict: string
    partner: string
    customer: string
    order: string
    amounts: string
    batch: string
    reversal: string
    maker: string
    reviewer: string
    reference: string
    receipt: string
    mature: string
    draft: string
    approve: string
    pay: string
    pay_unknown: string
    reconcile: string
    refund: string
    append_order: string
    previous_run: string
    offset: string
    next_amount: string
    state_order: string
    state_mature: string
    state_draft: string
    state_approved: string
    state_unknown: string
    state_zero: string
    state_paid: string
  }

  brandName: string
  brandSubtitle: string

  nav: {
    home: string
    divination: string
    dailyFortune: string
    profile: string
    recharge: string
    history: string
    admin: string
    login: string
    register: string
    logout: string
    back: string
    settings: string
  }

  auth: {
    login: string
    register: string
    email: string
    password: string
    confirmPassword: string
    fullName: string
    rememberMe: string
    forgotPassword: string
    noAccount: string
    hasAccount: string
    orContinueWith: string
    loginSuccess: string
    registerSuccess: string
    logoutSuccess: string
    emailRequired: string
    passwordRequired: string
    passwordMinLength: string
    passwordsDoNotMatch: string
    invalidCredentials: string
    emailAlreadyRegistered: string
    resetPasswordSent: string
    resetPassword: string
    resetPasswordDescription: string
    sendResetLink: string
    backToLogin: string
    setNewPassword: string
    invalidResetLink: string
    passwordUpdated: string
    showPassword: string
    hidePassword: string
    updatePassword: string
    verifyEmail: string
    verifyCode: string
    emailPlaceholder: string
    fullNamePlaceholder: string
    passwordPlaceholder: string
    passwordRegisterPlaceholder: string
    confirmPasswordPlaceholder: string
    verifyCodePlaceholder: string
    verifyCodeSent: string
    verify: string
    resendCode: string
    resendCodeIn: string
    backToRegister: string
    verifySuccess: string
  }

  home: {
    hero: {
      title: string
      subtitle: string
      cta: string
    }
    dailyFortune: {
      title: string
      subtitle: string
      freeDraw: string
      claimed: string
      claimedMessage: string
    }
    features: {
      title: string
      aiInterpretation: string
      aiInterpretationDesc: string
      dailyLuck: string
      dailyLuckDesc: string
      privacyFirst: string
      privacyFirstDesc: string
    }
    examples: {
      title: string
      viewMore: string
      question: string
      likes: string
      readMore: string
    }
  }

  divination: {
    title: string
    inputPlaceholder: string
    inputHint: string
    drawButton: string
    drawing: string
    interpreting: string
    yourQuestion: string
    drawnCards: string
    result: string
    interpretation: string
    drawAgain: string
    creditsRequired: string
    insufficientCredits: string
    goToRecharge: string
    costHint: string
    selectQuestion: string
  }

  dailyFortune: {
    title: string
    claim: string
    claimed: string
    comeBackTomorrow: string
    todayFortune: string
    starsDrawn: string
  }

  profile: {
    title: string
    credits: string
    recharge: string
    personalInfo: string
    divinationHistory: string
    settings: string
    email: string
    name: string
    memberSince: string
    language: string
    about: string
    help: string
    logout: string
    noHistory: string
  }

  recharge: {
    title: string
    subtitle: string
    selectPackage: string
    basic: string
    standard: string
    premium: string
    ultimate: string
    popular: string
    bonus: string
    credits: string
    perMonth: string
    checkout: string
    processing: string
    success: string
    successMessage: string
    fail: string
    failMessage: string
    tryAgain: string
  }

  history: {
    title: string
    noRecords: string
    viewDetails: string
  }

  admin: {
    title: string
    password: string
    login: string
    knowledgeBase: string
    prompts: string
    config: string
    add: string
    edit: string
    delete: string
    save: string
    cancel: string
    name: string
    content: string
    version: string
    active: string
    temperature: string
    maxTokens: string
    topP: string
    accessDenied: string
    noPermission: string
    backToHome: string
    backToSite: string
    addPrompt: string
    saveConfig: string
    temperatureDesc: string
    maxTokensDesc: string
    topPDesc: string
    titlePlaceholder: string
    contentPlaceholder: string
    promptNamePlaceholder: string
    promptContentPlaceholder: string
    overview: string
    cases: string
    fortune: string
    users: string
    casesDesc: string
    fortuneDesc: string
    usersDesc: string
    knowledgeDesc: string
    promptsDesc: string
    systemStatus: string
    systemStatusDesc: string
    statusNormal: string
    dbConnected: string
    aiAvailable: string
    quickGuide: string
    manageCases: string
    manageFortune: string
    manageUsers: string
    manageKnowledge: string
    managePrompts: string
    addCase: string
    editCase: string
    question: string
    interpretationSummary: string
    stars: string
    starsPlaceholder: string
    likes: string
    displayOrder: string
    moveUp: string
    moveDown: string
    confirmDeleteCase: string
    noCases: string
    fortuneEnabled: string
    fortunePrompt: string
    fortuneStarsCount: string
    fortuneStats: string
    fortuneClaimedToday: string
    fortuneTotal: string
    userList: string
    searchUsers: string
    adjustCredits: string
    currentCredits: string
    creditAdjustment: string
    role: string
    email: string
    noUsers: string
  }

  common: {
    loading: string
    submit: string
    cancel: string
    confirm: string
    success: string
    error: string
    warning: string
    info: string
    yes: string
    no: string
    ok: string
    close: string
    save: string
    delete: string
    edit: string
    add: string
    search: string
    refresh: string
    prev: string
    next: string
    more: string
  }

  footer: {
    copyright: string
    terms: string
    privacy: string
    refund: string
    contact: string
  }

  cardCategories: {
    major: string
    auxiliary: string
    malefic: string
    supporting: string
  }

  elements: {
    fire: string
    earth: string
    metal: string
    water: string
    wood: string
  }

  referral: {
    inviteEarn: string
    share: string
    shareTitle: string
    shareDescription: string
    copyLink: string
    copied: string
    shareTwitter: string
    shareWhatsApp: string
    shareFacebook: string
    myReferrals: string
    inviteCode: string
    totalReferrals: string
    creditsEarned: string
    referralHistory: string
    noReferrals: string
    inviteFriend: string
    perReferralReward: string
    friendJoined: string
    inviteBannerInvited: string
    inviteBannerText: string
    claimBonus: string
  }

  toast: {
    otpSent: string
    registrationSuccess: string
    verifySuccess: string
    otpResent: string
    loginSuccess: string
    networkError: string
    logoutSuccess: string
    resetPasswordSent: string
    profileUpdated: string
    insufficientCredits: string
    creditsAdded: string
    divinationComplete: string
    divinationFailed: string
    paymentSuccess: string
    paymentNotReady: string
    paymentFailed: string
    copyFailed: string
    noBlessings: string
    blessingDrawn: string
    blessingFailed: string
    fillAllFields: string
    added: string
    addFailed: string
    updated: string
    updateFailed: string
    deleted: string
    deleteFailed: string
    configSaved: string
    configSaveFailed: string
    loadFailed: string
    invalidAmount: string
    creditsAdjusted: string
    creditsAdjustFailed: string
    roleUpdated: string
    roleUpdateFailed: string
    saveFailed: string
    reorderFailed: string
    fillBothFields: string
  }

  affiliateOperations: {
    pilotDispute: string
    pilotTitle: string
    pilotInstructions: string
    pilotPartner: string
    pilotChoosePartner: string
    pilotCreate: string
    pilotSuccess: string
    pilotMature: string
    pilotRefund: string
    pilotRestart: string
    pilotPaymentId: string
    pilotChecking: string
    pilotPartnerAccess: string
    pilotPartnerInstructions: string
    incompleteBatch: string
    title: string
    help: string
    testOrder: string
    selectOrder: string
    taxMinor: string
    paymentFeeMinor: string
    fxFeeMinor: string
    evidenceLabel: string
    verifying: string
    submit: string
    netVerified: string
    replayedNet: string
    batchTransitionRejected: string
    paymentsSynced: string
    pilotApplied: string
    receiptSaved: string
    invalidReceiptFile: string
    batchCreated: string
    batchStatusSaved: string
    eventReviewed: string
    holdReleased: string
    partnerSaved: string
    ruleSaved: string
    feeDraftSaved: string
    newIntent: string
    awaitingReceipt: string
    versionChanged: string
    requestConflict: string
    invalidInput: string
    invalidResponse: string
    unauthenticated: string
    forbidden: string
    rateLimited: string
    responseUnconfirmed: string
    networkError: string
    refreshFailed: string
    required: string
    invalidPaymentId: string
    invalidCurrency: string
    invalidAmount: string
    evidenceTooShort: string
    paymentNotFound: string
    notTestOrder: string
    unsupportedCurrency: string
    currencyMismatch: string
    grossMismatch: string
    feesExceedGross: string
  }
}

type LeafPaths<T, Prefix extends string = ''> =
  T extends string
    ? Prefix
    : {
        [K in keyof T & string]: LeafPaths<T[K], Prefix extends '' ? K : `${Prefix}.${K}`>
      }[keyof T & string]

export type TranslationKey = LeafPaths<Translations>
