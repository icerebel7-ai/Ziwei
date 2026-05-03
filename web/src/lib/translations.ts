export const translations = {
  zh: {
    // Navigation
    home: '首页',
    profile: '个人中心',
    divination: '开始占卜',
    
    // Auth
    login: '登录',
    signup: '注册',
    logout: '退出登录',
    email: '邮箱',
    password: '密码',
    name: '姓名',
    confirmPassword: '确认密码',
    forgotPassword: '忘记密码？',
    rememberMe: '记住我',
    or: '或',
    loginWith: '使用 {provider} 登录',
    signupWith: '使用 {provider} 注册',
    alreadyHaveAccount: '已有账号？',
    noAccount: '还没有账号？',
    
    // Profile
    myProfile: '我的账户',
    credits: '积分余额',
    divinationHistory: '占卜记录',
    loginInfo: '登录信息',
    recharge: '充值',
    language: '语言设置',
    about: '关于我们',
    help: '帮助中心',
    
    // Divination
    askQuestion: '输入您的问题',
    questionPlaceholder: '请输入您想要占卜的问题...',
    startDivination: '开始占卜',
    drawCards: '抽取卡牌',
    cardDrawing: '正在抽取卡牌...',
    result: '占卜结果',
    question: '问题',
    cards: '卡牌',
    interpretation: '解读',
    insufficientCredits: '积分不足',
    creditsRequired: '需要 10 积分',
    
    // Credits
    currentCredits: '当前积分',
    purchaseCredits: '购买积分',
    selectPackage: '选择套餐',
    credits100: '100 积分',
    credits500: '500 积分',
    credits1000: '1000 积分',
    credits5000: '5000 积分',
    price: '价格',
    purchase: '购买',
    
    // Daily Fortune
    dailyFortune: '每日运势',
    todayFortune: '今日运势',
    claimFortune: '免费抽取今日寄语',
    alreadyClaimed: '今日已抽取',
    fortuneMessage: '今日寄语',
    
    // Cases
    featuredCases: '精选案例',
    viewMore: '查看更多',
    feedback: '用户反馈',
    
    // Common
    loading: '加载中...',
    error: '错误',
    success: '成功',
    cancel: '取消',
    confirm: '确认',
    save: '保存',
    back: '返回',
    next: '下一步',
    
    // Messages
    loginSuccess: '登录成功',
    signupSuccess: '注册成功',
    purchaseSuccess: '购买成功',
    divinationSuccess: '占卜完成',
    errorOccurred: '发生错误，请重试',
  },
  en: {
    // Navigation
    home: 'Home',
    profile: 'Profile',
    divination: 'Start Reading',
    
    // Auth
    login: 'Login',
    signup: 'Sign Up',
    logout: 'Logout',
    email: 'Email',
    password: 'Password',
    name: 'Name',
    confirmPassword: 'Confirm Password',
    forgotPassword: 'Forgot Password?',
    rememberMe: 'Remember Me',
    or: 'or',
    loginWith: 'Login with {provider}',
    signupWith: 'Sign up with {provider}',
    alreadyHaveAccount: 'Already have an account?',
    noAccount: "Don't have an account?",
    
    // Profile
    myProfile: 'My Profile',
    credits: 'Credits Balance',
    divinationHistory: 'Reading History',
    loginInfo: 'Login Information',
    recharge: 'Recharge',
    language: 'Language',
    about: 'About Us',
    help: 'Help Center',
    
    // Divination
    askQuestion: 'Ask Your Question',
    questionPlaceholder: 'Enter your question for divination...',
    startDivination: 'Start Reading',
    drawCards: 'Draw Cards',
    cardDrawing: 'Drawing cards...',
    result: 'Reading Result',
    question: 'Question',
    cards: 'Cards',
    interpretation: 'Interpretation',
    insufficientCredits: 'Insufficient Credits',
    creditsRequired: '10 credits required',
    
    // Credits
    currentCredits: 'Current Credits',
    purchaseCredits: 'Purchase Credits',
    selectPackage: 'Select Package',
    credits100: '100 Credits',
    credits500: '500 Credits',
    credits1000: '1000 Credits',
    credits5000: '5000 Credits',
    price: 'Price',
    purchase: 'Purchase',
    
    // Daily Fortune
    dailyFortune: 'Daily Fortune',
    todayFortune: "Today's Fortune",
    claimFortune: 'Claim Free Daily Message',
    alreadyClaimed: 'Already Claimed Today',
    fortuneMessage: 'Daily Message',
    
    // Cases
    featuredCases: 'Featured Cases',
    viewMore: 'View More',
    feedback: 'User Feedback',
    
    // Common
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    cancel: 'Cancel',
    confirm: 'Confirm',
    save: 'Save',
    back: 'Back',
    next: 'Next',
    
    // Messages
    loginSuccess: 'Login successful',
    signupSuccess: 'Sign up successful',
    purchaseSuccess: 'Purchase successful',
    divinationSuccess: 'Reading completed',
    errorOccurred: 'An error occurred, please try again',
  }
};

export type Language = 'zh' | 'en';
export type TranslationKey = keyof typeof translations.zh;
