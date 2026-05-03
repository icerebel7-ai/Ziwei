export const translations = {
  en: {
    // Navigation
    home: "Home",
    profile: "Profile",
    history: "History",
    showcase: "Showcase",
    dailyFortune: "Daily Fortune",
    
    // Auth
    signUp: "Sign Up",
    signIn: "Sign In",
    signOut: "Sign Out",
    email: "Email",
    password: "Password",
    name: "Name",
    confirmPassword: "Confirm Password",
    forgotPassword: "Forgot Password?",
    noAccount: "Don't have an account?",
    haveAccount: "Already have an account?",
    orContinueWith: "Or continue with",
    rememberMe: "Remember Me",
    
    // Profile
    myProfile: "My Profile",
    credits: "Credits",
    recharge: "Recharge",
    language: "Language",
    loginInfo: "Login Info",
    aboutUs: "About Us",
    help: "Help",
    
    // Divination
    askQuestion: "Ask Your Question",
    questionPlaceholder: "What would you like to know?",
    startDivination: "Start Divination",
    drawCards: "Draw Cards",
    insufficientCredits: "Insufficient credits. Please recharge.",
    creditsCost: "Cost: 10 credits per reading",
    divinationResult: "Divination Result",
    yourCards: "Your Cards",
    
    // Recharge
    selectPackage: "Select Credit Package",
    credits100: "100 Credits",
    credits500: "500 Credits",
    credits1000: "1000 Credits",
    credits5000: "5000 Credits",
    purchaseNow: "Purchase Now",
    paymentSuccess: "Payment Successful",
    paymentFailed: "Payment Failed",
    
    // History
    divinationHistory: "Divination History",
    noHistory: "No divination history yet",
    question: "Question",
    result: "Result",
    date: "Date",
    
    // Showcase
    featuredCases: "Featured Cases",
    userFeedback: "User Feedback",
    
    // Daily Fortune
    todaysFortune: "Today's Fortune",
    claimDailyFortune: "Claim Daily Fortune",
    alreadyClaimed: "Already claimed today",
    dailyMessage: "Daily Message",
    
    // Common
    loading: "Loading...",
    submit: "Submit",
    cancel: "Cancel",
    confirm: "Confirm",
    close: "Close",
    save: "Save",
    error: "Error",
    success: "Success",
    
    // Messages
    welcomeBack: "Welcome back!",
    loginSuccess: "Login successful",
    signupSuccess: "Sign up successful",
    updateSuccess: "Update successful",
    
    // Card Drawing
    clickToDraw: "Click to draw 3 cards",
    drawing: "Drawing cards...",
    revealCards: "Reveal Cards",
    
    // About
    aboutTitle: "About Zi Wei Dou Shu",
    aboutText: "Zi Wei Dou Shu is an ancient Chinese divination system that uses the positions of stars to provide insights into your life questions. Each card represents different celestial energies that influence various aspects of your journey.",
    
    helpTitle: "How to Use",
    helpText: "1. Enter your question clearly\n2. Click to draw 3 cards\n3. Receive AI-powered interpretation based on traditional Zi Wei Dou Shu wisdom\n4. Each reading costs 10 credits",
  },
  
  zh: {
    // 导航
    home: "首页",
    profile: "个人中心",
    history: "占卜记录",
    showcase: "案例展示",
    dailyFortune: "每日运势",
    
    // 认证
    signUp: "注册",
    signIn: "登录",
    signOut: "退出登录",
    email: "邮箱",
    password: "密码",
    name: "姓名",
    confirmPassword: "确认密码",
    forgotPassword: "忘记密码？",
    noAccount: "还没有账号？",
    haveAccount: "已有账号？",
    orContinueWith: "或使用以下方式继续",
    rememberMe: "记住我",
    
    // 个人中心
    myProfile: "个人中心",
    credits: "积分",
    recharge: "充值",
    language: "语言",
    loginInfo: "登录信息",
    aboutUs: "关于我们",
    help: "帮助",
    
    // 占卜
    askQuestion: "请输入您的问题",
    questionPlaceholder: "您想了解什么？",
    startDivination: "开始占卜",
    drawCards: "抽取卡牌",
    insufficientCredits: "积分不足，请充值。",
    creditsCost: "每次占卜消耗10积分",
    divinationResult: "占卜结果",
    yourCards: "您的卡牌",
    
    // 充值
    selectPackage: "选择积分套餐",
    credits100: "100积分",
    credits500: "500积分",
    credits1000: "1000积分",
    credits5000: "5000积分",
    purchaseNow: "立即购买",
    paymentSuccess: "支付成功",
    paymentFailed: "支付失败",
    
    // 历史记录
    divinationHistory: "占卜记录",
    noHistory: "暂无占卜记录",
    question: "问题",
    result: "结果",
    date: "日期",
    
    // 案例展示
    featuredCases: "精选案例",
    userFeedback: "用户反馈",
    
    // 每日运势
    todaysFortune: "今日运势",
    claimDailyFortune: "领取今日寄语",
    alreadyClaimed: "今日已领取",
    dailyMessage: "今日寄语",
    
    // 通用
    loading: "加载中...",
    submit: "提交",
    cancel: "取消",
    confirm: "确认",
    close: "关闭",
    save: "保存",
    error: "错误",
    success: "成功",
    
    // 消息
    welcomeBack: "欢迎回来！",
    loginSuccess: "登录成功",
    signupSuccess: "注册成功",
    updateSuccess: "更新成功",
    
    // 抽卡
    clickToDraw: "点击抽取3张卡牌",
    drawing: "抽取中...",
    revealCards: "揭示卡牌",
    
    // 关于
    aboutTitle: "关于紫微斗数",
    aboutText: "紫微斗数是中国古老的占卜系统，通过星辰的位置为您的人生问题提供洞察。每张卡牌代表不同的天体能量，影响您旅程的各个方面。",
    
    helpTitle: "使用方法",
    helpText: "1. 清楚地输入您的问题\n2. 点击抽取3张卡牌\n3. 获得基于传统紫微斗数智慧的AI解读\n4. 每次占卜消耗10积分",
  }
};

export type Language = 'en' | 'zh';
export type TranslationKey = keyof typeof translations.en;
