export type Language = 'zh' | 'en'

export interface Translations {
  // Brand
  brandName: string
  brandSubtitle: string
  
  // Navigation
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
  
  // Auth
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
    resetPasswordSent: string
    resetPassword: string
    updatePassword: string
    verifyEmail: string
    verifyCode: string
    verifyCodePlaceholder: string
    verifyCodeSent: string
    verify: string
    resendCode: string
    resendCodeIn: string
    backToRegister: string
    verifySuccess: string
  }
  
  // Home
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
  
  // Divination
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
  
  // Daily Fortune
  dailyFortune: {
    title: string
    claim: string
    claimed: string
    comeBackTomorrow: string
    todayFortune: string
    starsDrawn: string
  }
  
  // Profile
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
  
  // Recharge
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
  
  // History
  history: {
    title: string
    noRecords: string
    viewDetails: string
  }
  
  // Admin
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
    // New keys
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
  
  // Common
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
  
  // Footer
  footer: {
    copyright: string
    terms: string
    privacy: string
    contact: string
  }
  
  // Card Categories
  cardCategories: {
    major: string
    auxiliary: string
    malefic: string
    supporting: string
  }
  
  // Elements
  elements: {
    fire: string
    earth: string
    metal: string
    water: string
    wood: string
  }

  // Referral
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
  }

  // Toast messages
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
}

const zh: Translations = {
  brandName: '紫微斗数',
  brandSubtitle: '卡牌占卜',
  
  nav: {
    home: '首页',
    divination: '占卜',
    dailyFortune: '每日运势',
    profile: '个人中心',
    recharge: '充值',
    history: '占卜记录',
    admin: '管理后台',
    login: '登录',
    register: '注册',
    logout: '退出登录',
    back: '返回',
    settings: '设置',
  },
  
  auth: {
    login: '登录',
    register: '注册',
    email: '邮箱',
    password: '密码',
    confirmPassword: '确认密码',
    fullName: '姓名',
    rememberMe: '记住我',
    forgotPassword: '忘记密码？',
    noAccount: '还没有账号？',
    hasAccount: '已有账号？',
    orContinueWith: '或使用以下方式继续',
    loginSuccess: '登录成功',
    registerSuccess: '注册成功',
    logoutSuccess: '已退出登录',
    emailRequired: '请输入邮箱',
    passwordRequired: '请输入密码',
    passwordMinLength: '密码至少6位',
    passwordsDoNotMatch: '两次密码不一致',
    invalidCredentials: '邮箱或密码错误',
    resetPasswordSent: '重置密码链接已发送到邮箱',
    resetPassword: '重置密码',
    updatePassword: '更新密码',
    verifyEmail: '验证邮箱',
    verifyCode: '验证码',
    verifyCodePlaceholder: '请输入6位验证码',
    verifyCodeSent: '验证码已发送至您的邮箱',
    verify: '验证',
    resendCode: '重新发送验证码',
    resendCodeIn: '秒后可重新发送',
    backToRegister: '返回注册',
    verifySuccess: '邮箱验证成功！',
  },
  
  home: {
    hero: {
      title: '向星盘提问，抽牌见答案',
      subtitle: '紫微斗数占卜将千年古法命理中的星曜与宫位智慧，浓缩进一套占卜牌阵——每一张牌都承载着星盘的能量与指引。无需生辰，无需推算，只要你带着一个真诚的问题，一次抽牌，星盘自会开口。',
      cta: '问问星宿',
    },
    dailyFortune: {
      title: '今日运势',
      subtitle: '每日免费抽取星曜',
      freeDraw: '免费抽取',
      claimed: '已抽取',
      claimedMessage: '明天再来看看运势吧',
    },
    features: {
      title: '为什么是紫微斗数',
      aiInterpretation: 'AI 深度解读',
      aiInterpretationDesc: '基于 DeepSeek 大模型与千年紫微知识库，每次解读都精准回应你的问题',
      dailyLuck: '每日天干地支运势',
      dailyLuckDesc: '根据当日干支历法生成专属建议，宜忌、财神方位、每日寄语一览无余',
      privacyFirst: '隐私保护',
      privacyFirstDesc: '你的提问仅用于本次占卜，绝不存储或对外共享',
    },
    examples: {
      title: '真实问题 · 真实天机',
      viewMore: '查看更多',
      question: '问题',
      likes: '点赞',
      readMore: '阅读全文',
    },
  },
  
  divination: {
    title: '占卜',
    inputPlaceholder: '请输入您想咨询的问题...',
    inputHint: '请描述您想了解的事情，越具体解读越准确',
    drawButton: '抽取卡牌',
    drawing: '抽取中...',
    interpreting: 'AI解读中...',
    yourQuestion: '您的问题',
    drawnCards: '抽取的卡牌',
    result: '占卜结果',
    interpretation: 'AI解读',
    drawAgain: '再次占卜',
    creditsRequired: '消耗10积分',
    insufficientCredits: '积分不足',
    goToRecharge: '前往充值',
    costHint: '每次占卜消耗10积分',
    selectQuestion: '请先输入您的问题',
  },
  
  dailyFortune: {
    title: '每日运势',
    claim: '抽取今日运势',
    claimed: '已抽取',
    comeBackTomorrow: '明天再来看看运势吧',
    todayFortune: '今日运势',
    starsDrawn: '今日星曜',
  },
  
  profile: {
    title: '个人中心',
    credits: '积分余额',
    recharge: '充值',
    personalInfo: '个人信息',
    divinationHistory: '占卜记录',
    settings: '设置',
    email: '邮箱',
    name: '姓名',
    memberSince: '注册时间',
    language: '语言',
    about: '关于我们',
    help: '帮助支持',
    logout: '退出登录',
    noHistory: '暂无占卜记录',
  },
  
  recharge: {
    title: '充值积分',
    subtitle: '选择适合您的套餐',
    selectPackage: '选择套餐',
    basic: '基础版',
    standard: '标准版',
    premium: '高级版',
    ultimate: '终极版',
    popular: '最受欢迎',
    bonus: '赠送',
    credits: '积分',
    perMonth: '/月',
    checkout: '立即购买',
    processing: '处理中...',
    success: '支付成功',
    successMessage: '积分已到账，请刷新页面查看',
    fail: '支付失败',
    failMessage: '支付未能完成，请重试',
    tryAgain: '重试',
  },
  
  history: {
    title: '占卜记录',
    noRecords: '暂无占卜记录',
    viewDetails: '查看详情',
  },
  
  admin: {
    title: '管理后台',
    password: '管理员密码',
    login: '登录',
    knowledgeBase: '知识库',
    prompts: 'Prompt管理',
    config: '模型配置',
    add: '添加',
    edit: '编辑',
    delete: '删除',
    save: '保存',
    cancel: '取消',
    name: '名称',
    content: '内容',
    version: '版本',
    active: '启用',
    temperature: '温度',
    maxTokens: '最大Token',
    topP: 'Top P',
    accessDenied: '无权访问',
    noPermission: '您没有管理员权限。',
    backToHome: '返回首页',
    backToSite: '返回网站',
    addPrompt: '添加Prompt',
    saveConfig: '保存配置',
    temperatureDesc: '控制随机性 (0-2)，值越高越有创意。',
    maxTokensDesc: '最大回复长度。',
    topPDesc: '核采样阈值 (0-1)。',
    titlePlaceholder: '标题',
    contentPlaceholder: '内容',
    promptNamePlaceholder: 'Prompt名称',
    promptContentPlaceholder: 'Prompt内容...',
    overview: '总览',
    cases: '案例展示',
    fortune: '运势配置',
    users: '用户管理',
    casesDesc: '管理网站首页展示的占卜案例，包括问题、结果和用户评价',
    fortuneDesc: '配置每日运势信息，为用户提供当天的运势提示和建议',
    usersDesc: '查看用户列表，调整用户积分余额，处理积分相关问题',
    knowledgeDesc: '管理每张卡牌的详细解读，包括事业、感情、财运、健康等方面',
    promptsDesc: '配置AI占卜解读的提示词模板，优化占卜结果质量',
    systemStatus: '系统状态',
    systemStatusDesc: '查看系统运行状态',
    statusNormal: '正常运行',
    dbConnected: '已连接',
    aiAvailable: '可用',
    quickGuide: '快速指南 / Quick Guide',
    manageCases: '管理案例',
    manageFortune: '配置运势',
    manageUsers: '管理用户',
    manageKnowledge: '管理知识库',
    managePrompts: '管理提示词',
    addCase: '添加案例',
    editCase: '编辑案例',
    question: '问题',
    interpretationSummary: '解读摘要',
    stars: '星宿',
    starsPlaceholder: '星宿ID，用逗号分隔（如 zixuan,tianji,wuqu）',
    likes: '点赞',
    displayOrder: '展示顺序',
    moveUp: '上移',
    moveDown: '下移',
    confirmDeleteCase: '确定要删除此案例吗？',
    noCases: '暂无案例，点击上方按钮添加',
    fortuneEnabled: '启用每日运势',
    fortunePrompt: '运势提示词',
    fortuneStarsCount: '抽取星宿数量',
    fortuneStats: '运势统计',
    fortuneClaimedToday: '今日领取人数',
    fortuneTotal: '累计领取次数',
    userList: '用户列表',
    searchUsers: '搜索用户（邮箱）',
    adjustCredits: '调整积分',
    currentCredits: '当前积分',
    creditAdjustment: '调整数额',
    role: '角色',
    email: '邮箱',
    noUsers: '暂无用户数据',
  },
  
  common: {
    loading: '加载中...',
    submit: '提交',
    cancel: '取消',
    confirm: '确认',
    success: '成功',
    error: '错误',
    warning: '警告',
    info: '提示',
    yes: '是',
    no: '否',
    ok: '好的',
    close: '关闭',
    save: '保存',
    delete: '删除',
    edit: '编辑',
    add: '添加',
    search: '搜索',
    refresh: '刷新',
    prev: '上一页',
    next: '下一页',
    more: '更多',
  },
  
  footer: {
    copyright: '© 紫微斗数占卜. 保留所有权利.',
    terms: '服务条款',
    privacy: '隐私政策',
    contact: '联系我们',
  },
  
  cardCategories: {
    major: '主星',
    auxiliary: '辅星',
    malefic: '煞星',
    supporting: '助星',
  },
  
  elements: {
    fire: '火',
    earth: '土',
    metal: '金',
    water: '水',
    wood: '木',
  },

  referral: {
    inviteEarn: '邀请赚积分',
    share: '分享',
    shareTitle: '邀请好友，赚取免费占卜',
    shareDescription: '每成功邀请一位好友注册，获得10积分（1次免费占卜）',
    copyLink: '复制链接',
    copied: '已复制！',
    shareTwitter: '分享到 Twitter',
    shareWhatsApp: '分享到 WhatsApp',
    shareFacebook: '分享到 Facebook',
    myReferrals: '我的邀请',
    inviteCode: '邀请码',
    totalReferrals: '成功邀请',
    creditsEarned: '获得积分',
    referralHistory: '邀请记录',
    noReferrals: '还没有邀请记录，分享链接给好友吧！',
    inviteFriend: '邀请好友',
    perReferralReward: '每次邀请奖励10积分',
    friendJoined: '你的好友加入了 WhatsFate！+10积分已到账',
  },

  toast: {
    otpSent: '验证码已发送至您的邮箱，请查收',
    registrationSuccess: '注册成功！',
    verifySuccess: '邮箱验证成功！',
    otpResent: '验证码已重新发送，请查收邮箱',
    loginSuccess: '登录成功',
    networkError: '网络连接失败，请检查网络连接',
    logoutSuccess: '已退出登录',
    resetPasswordSent: '重置密码邮件已发送！',
    profileUpdated: '个人信息已更新！',
    insufficientCredits: '积分不足',
    creditsAdded: '积分已到账！',
    divinationComplete: '占卜完成',
    divinationFailed: '解读失败，请重试',
    paymentSuccess: '支付成功！积分已到账，请刷新页面查看。',
    paymentNotReady: '支付系统未就绪',
    paymentFailed: '支付失败，请重试',
    copyFailed: '复制失败',
    noBlessings: '暂无可用寄语',
    blessingDrawn: '寄语已抽取！',
    blessingFailed: '抽取失败，请重试',
    fillAllFields: '请填写所有字段',
    added: '添加成功',
    addFailed: '添加失败',
    updated: '更新成功',
    updateFailed: '更新失败',
    deleted: '删除成功',
    deleteFailed: '删除失败',
    configSaved: '配置已保存',
    configSaveFailed: '保存配置失败',
    loadFailed: '加载失败',
    invalidAmount: '金额无效',
    creditsAdjusted: '积分已调整',
    creditsAdjustFailed: '积分调整失败',
    roleUpdated: '角色已更新',
    roleUpdateFailed: '角色更新失败',
    saveFailed: '保存失败',
    reorderFailed: '排序失败',
    fillBothFields: '请填写中英文寄语',
  },
}

const en: Translations = {
  brandName: 'Ziwei',
  brandSubtitle: 'Card Divination',
  
  nav: {
    home: 'Home',
    divination: 'Divination',
    dailyFortune: 'Daily Fortune',
    profile: 'Profile',
    recharge: 'Recharge',
    history: 'History',
    admin: 'Admin',
    login: 'Login',
    register: 'Register',
    logout: 'Logout',
    back: 'Back',
    settings: 'Settings',
  },
  
  auth: {
    login: 'Login',
    register: 'Register',
    email: 'Email',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    fullName: 'Full Name',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    noAccount: "Don't have an account?",
    hasAccount: 'Already have an account?',
    orContinueWith: 'Or continue with',
    loginSuccess: 'Login successful',
    registerSuccess: 'Registration successful',
    logoutSuccess: 'Logged out successfully',
    emailRequired: 'Email is required',
    passwordRequired: 'Password is required',
    passwordMinLength: 'Password must be at least 6 characters',
    passwordsDoNotMatch: 'Passwords do not match',
    invalidCredentials: 'Invalid email or password',
    resetPasswordSent: 'Password reset link sent to your email',
    resetPassword: 'Reset Password',
    updatePassword: 'Update Password',
    verifyEmail: 'Verify Email',
    verifyCode: 'Verification Code',
    verifyCodePlaceholder: 'Enter 6-digit code',
    verifyCodeSent: 'Verification code sent to your email',
    verify: 'Verify',
    resendCode: 'Resend Code',
    resendCodeIn: 's to resend',
    backToRegister: 'Back to Register',
    verifySuccess: 'Email verified successfully!',
  },
  
  home: {
    hero: {
      title: 'Bring a Question, Draw Your Answer',
      subtitle: 'Zi Wei Dou Shu Oracle distills a thousand years of Chinese star wisdom into a card-based divination system — each card carries the energy and guidance of an ancient palace or star. No birth date, no calculations. Just one honest question and one draw — and the stars will speak.',
      cta: 'Ask the Stars',
    },
    dailyFortune: {
      title: "Today's Fortune",
      subtitle: 'Daily free star draw',
      freeDraw: 'Free Draw',
      claimed: 'Claimed',
      claimedMessage: 'Come back tomorrow for your fortune',
    },
    features: {
      title: 'Why Zi Wei Dou Shu',
      aiInterpretation: 'Deep AI Interpretation',
      aiInterpretationDesc: 'Powered by DeepSeek with a thousand-year Ziwei knowledge base — precise answers to your real questions',
      dailyLuck: 'Daily Gan-Zhi Almanac',
      dailyLuckDesc: "Fortune guidance generated from today's heavenly stems and earthly branches — auspicious acts, wealth direction, and a daily blessing",
      privacyFirst: 'Privacy First',
      privacyFirstDesc: 'Your question is used only for this reading and never stored or shared',
    },
    examples: {
      title: 'Real Readings. Real Revelations.',
      viewMore: 'View More',
      question: 'Question',
      likes: 'Likes',
      readMore: 'Read More',
    },
  },
  
  divination: {
    title: 'Divination',
    inputPlaceholder: 'Enter your question...',
    inputHint: 'Describe what you want to know. The more specific, the more accurate.',
    drawButton: 'Draw Cards',
    drawing: 'Drawing...',
    interpreting: 'AI Interpreting...',
    yourQuestion: 'Your Question',
    drawnCards: 'Drawn Cards',
    result: 'Divination Result',
    interpretation: 'AI Interpretation',
    drawAgain: 'Draw Again',
    creditsRequired: 'Costs 10 credits',
    insufficientCredits: 'Insufficient Credits',
    goToRecharge: 'Go to Recharge',
    costHint: 'Each divination costs 10 credits',
    selectQuestion: 'Please enter your question first',
  },
  
  dailyFortune: {
    title: 'Daily Fortune',
    claim: 'Draw Today\'s Fortune',
    claimed: 'Claimed',
    comeBackTomorrow: 'Come back tomorrow',
    todayFortune: "Today's Fortune",
    starsDrawn: "Today's Stars",
  },
  
  profile: {
    title: 'Profile',
    credits: 'Credits Balance',
    recharge: 'Recharge',
    personalInfo: 'Personal Info',
    divinationHistory: 'Divination History',
    settings: 'Settings',
    email: 'Email',
    name: 'Name',
    memberSince: 'Member Since',
    language: 'Language',
    about: 'About Us',
    help: 'Help & Support',
    logout: 'Logout',
    noHistory: 'No divination records',
  },
  
  recharge: {
    title: 'Recharge Credits',
    subtitle: 'Choose your plan',
    selectPackage: 'Select Package',
    basic: 'Basic',
    standard: 'Standard',
    premium: 'Premium',
    ultimate: 'Ultimate',
    popular: 'Popular',
    bonus: 'Bonus',
    credits: 'credits',
    perMonth: '/month',
    checkout: 'Checkout',
    processing: 'Processing...',
    success: 'Payment Successful',
    successMessage: 'Credits have been credited. Please refresh to see.',
    fail: 'Payment Failed',
    failMessage: 'Payment failed. Please try again.',
    tryAgain: 'Try Again',
  },
  
  history: {
    title: 'Divination History',
    noRecords: 'No records yet',
    viewDetails: 'View Details',
  },
  
  admin: {
    title: 'Admin Dashboard',
    password: 'Admin Password',
    login: 'Login',
    knowledgeBase: 'Knowledge Base',
    prompts: 'Prompt Management',
    config: 'Model Config',
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
    save: 'Save',
    cancel: 'Cancel',
    name: 'Name',
    content: 'Content',
    version: 'Version',
    active: 'Active',
    temperature: 'Temperature',
    maxTokens: 'Max Tokens',
    topP: 'Top P',
    accessDenied: 'Access Denied',
    noPermission: 'You do not have admin privileges.',
    backToHome: 'Back to Home',
    backToSite: 'Back to Site',
    addPrompt: 'Add Prompt',
    saveConfig: 'Save Configuration',
    temperatureDesc: 'Controls randomness (0-2). Higher = more creative.',
    maxTokensDesc: 'Maximum response length.',
    topPDesc: 'Nucleus sampling threshold (0-1).',
    titlePlaceholder: 'Title',
    contentPlaceholder: 'Content',
    promptNamePlaceholder: 'Prompt name',
    promptContentPlaceholder: 'Prompt content...',
    overview: 'Overview',
    cases: 'Cases',
    fortune: 'Fortune',
    users: 'Users',
    casesDesc: 'Manage divination cases shown on the homepage, including questions, results and ratings',
    fortuneDesc: 'Configure daily fortune info and provide daily guidance for users',
    usersDesc: 'View user list, adjust credit balances, handle credit issues',
    knowledgeDesc: 'Manage card interpretations including career, love, wealth and health aspects',
    promptsDesc: 'Configure AI divination prompt templates to optimize result quality',
    systemStatus: 'System Status',
    systemStatusDesc: 'View system running status',
    statusNormal: 'Running',
    dbConnected: 'Connected',
    aiAvailable: 'Available',
    quickGuide: 'Quick Guide',
    manageCases: 'Manage Cases',
    manageFortune: 'Manage Fortune',
    manageUsers: 'Manage Users',
    manageKnowledge: 'Manage Knowledge',
    managePrompts: 'Manage Prompts',
    addCase: 'Add Case',
    editCase: 'Edit Case',
    question: 'Question',
    interpretationSummary: 'Interpretation Summary',
    stars: 'Stars',
    starsPlaceholder: 'Star IDs, comma separated (e.g. zixuan,tianji,wuqu)',
    likes: 'Likes',
    displayOrder: 'Display Order',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    confirmDeleteCase: 'Are you sure you want to delete this case?',
    noCases: 'No cases yet. Click the button above to add one.',
    fortuneEnabled: 'Enable Daily Fortune',
    fortunePrompt: 'Fortune Prompt',
    fortuneStarsCount: 'Stars Per Draw',
    fortuneStats: 'Fortune Statistics',
    fortuneClaimedToday: 'Claimed Today',
    fortuneTotal: 'Total Claims',
    userList: 'User List',
    searchUsers: 'Search users (email)',
    adjustCredits: 'Adjust Credits',
    currentCredits: 'Current Credits',
    creditAdjustment: 'Adjustment Amount',
    role: 'Role',
    email: 'Email',
    noUsers: 'No user data',
  },
  
  common: {
    loading: 'Loading...',
    submit: 'Submit',
    cancel: 'Cancel',
    confirm: 'Confirm',
    success: 'Success',
    error: 'Error',
    warning: 'Warning',
    info: 'Info',
    yes: 'Yes',
    no: 'No',
    ok: 'OK',
    close: 'Close',
    save: 'Save',
    delete: 'Delete',
    edit: 'Edit',
    add: 'Add',
    search: 'Search',
    refresh: 'Refresh',
    prev: 'Previous',
    next: 'Next',
    more: 'More',
  },
  
  footer: {
    copyright: '© 2024 Ziwei Divination. All rights reserved.',
    terms: 'Terms of Service',
    privacy: 'Privacy Policy',
    contact: 'Contact Us',
  },
  
  cardCategories: {
    major: 'Major Stars',
    auxiliary: 'Auxiliary Stars',
    malefic: 'Malefic Stars',
    supporting: 'Supporting Stars',
  },
  
  elements: {
    fire: 'Fire',
    earth: 'Earth',
    metal: 'Metal',
    water: 'Water',
    wood: 'Wood',
  },

  referral: {
    inviteEarn: 'Invite & Earn',
    share: 'Share',
    shareTitle: 'Invite Friends, Earn Readings',
    shareDescription: 'Earn 10 credits (1 free reading) for each friend who signs up',
    copyLink: 'Copy Link',
    copied: 'Copied!',
    shareTwitter: 'Share on Twitter',
    shareWhatsApp: 'Share on WhatsApp',
    shareFacebook: 'Share on Facebook',
    myReferrals: 'My Referrals',
    inviteCode: 'Invite Code',
    totalReferrals: 'Successful Referrals',
    creditsEarned: 'Credits Earned',
    referralHistory: 'Referral History',
    noReferrals: 'No referrals yet. Share your link with friends!',
    inviteFriend: 'Invite Friends',
    perReferralReward: '10 credits per referral',
    friendJoined: 'Your friend joined WhatsFate! +10 credits added',
  },

  toast: {
    otpSent: 'Verification code sent to your email',
    registrationSuccess: 'Registration successful!',
    verifySuccess: 'Email verified successfully!',
    otpResent: 'Verification code resent, please check your email',
    loginSuccess: 'Login successful',
    networkError: 'Network connection failed, please check your connection',
    logoutSuccess: 'Logged out successfully',
    resetPasswordSent: 'Password reset email sent!',
    profileUpdated: 'Profile updated!',
    insufficientCredits: 'Insufficient credits',
    creditsAdded: 'Credits added!',
    divinationComplete: 'Divination complete',
    divinationFailed: 'Interpretation failed, please try again',
    paymentSuccess: 'Payment successful! Credits added. Please refresh.',
    paymentNotReady: 'Payment system not ready',
    paymentFailed: 'Payment failed, please try again',
    copyFailed: 'Failed to copy',
    noBlessings: 'No blessings available',
    blessingDrawn: 'Blessing drawn!',
    blessingFailed: 'Failed, please try again',
    fillAllFields: 'Please fill all fields',
    added: 'Added',
    addFailed: 'Failed to add',
    updated: 'Updated',
    updateFailed: 'Failed to update',
    deleted: 'Deleted',
    deleteFailed: 'Failed to delete',
    configSaved: 'Config saved',
    configSaveFailed: 'Failed to save config',
    loadFailed: 'Failed to load',
    invalidAmount: 'Invalid amount',
    creditsAdjusted: 'Credits adjusted',
    creditsAdjustFailed: 'Failed to adjust credits',
    roleUpdated: 'Role updated',
    roleUpdateFailed: 'Failed to update role',
    saveFailed: 'Failed to save',
    reorderFailed: 'Failed to reorder',
    fillBothFields: 'Please fill both fields',
  },
}

export const translations = { zh, en }

export const getTranslation = (language: Language): Translations => {
  return translations[language]
}

export const t = (language: Language, path: string): string => {
  const keys = path.split('.')
  let result: unknown = translations[language]
  
  for (const key of keys) {
    if (result && typeof result === 'object' && key in result) {
      result = (result as Record<string, unknown>)[key]
    } else {
      return path
    }
  }
  
  return typeof result === 'string' ? result : path
}

// Card translations
export const cardTranslations = {
  cards: {
    zixuan: { name: { zh: '紫微星', en: 'Zi Xuan' }, description: { zh: '帝王之星', en: 'Emperor Star' } },
    tianji: { name: { zh: '天机星', en: 'Tian Ji' }, description: { zh: '智慧之星', en: 'Cleverness Star' } },
    taiyang: { name: { zh: '太阳星', en: 'Tai Yang' }, description: { zh: '太阳之星', en: 'Sun Star' } },
    wuqu: { name: { zh: '武曲星', en: 'Wu Qu' }, description: { zh: '刚毅之星', en: 'Military Star' } },
    tiantong: { name: { zh: '天同星', en: 'Tian Tong' }, description: { zh: '福禄之星', en: 'Harmony Star' } },
    lianzhen: { name: { zh: '廉贞星', en: 'Lian Zhen' }, description: { zh: '囚星', en: 'Punishment Star' } },
    tianfu: { name: { zh: '天府星', en: 'Tian Fu' }, description: { zh: '府相之星', en: 'Wealth Star' } },
    taiyin: { name: { zh: '太阴星', en: 'Tai Yin' }, description: { zh: '月亮之星', en: 'Moon Star' } },
    tanlang: { name: { zh: '贪狼星', en: 'Tan Lang' }, description: { zh: '欲望之星', en: 'Greedy Wolf' } },
    jumen: { name: { zh: '巨门星', en: 'Ju Men' }, description: { zh: '暗星', en: 'Giant Gate' } },
    tianxiang: { name: { zh: '天相星', en: 'Tian Xiang' }, description: { zh: '印星', en: 'Minister Star' } },
    tianliang: { name: { zh: '天梁星', en: 'Tian Liang' }, description: { zh: '荫星', en: 'Roof Beam' } },
    qisha: { name: { zh: '七杀星', en: 'Qi Sha' }, description: { zh: '将星', en: 'Seven Killings' } },
    pojun: { name: { zh: '破军星', en: 'Po Jun' }, description: { zh: '耗星', en: 'Broken Army' } },
    wenchang: { name: { zh: '文昌星', en: 'Wen Chang' }, description: { zh: '文桂星', en: 'Civil Glory' } },
    wenqu: { name: { zh: '文曲星', en: 'Wen Qu' }, description: { zh: '文魁星', en: 'Literary Comet' } },
    zuofu: { name: { zh: '左辅星', en: 'Zuo Fu' }, description: { zh: '助星', en: 'Left Assistant' } },
    youbi: { name: { zh: '右弼星', en: 'You Bi' }, description: { zh: '护星', en: 'Right Guard' } },
    tiankui: { name: { zh: '天魁星', en: 'Tian Kui' }, description: { zh: '魁星', en: 'Heaven Crest' } },
    tianyue: { name: { zh: '天钺星', en: 'Tian Yue' }, description: { zh: '钺星', en: 'Heaven Bond' } },
  }
}
