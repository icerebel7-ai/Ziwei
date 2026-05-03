import { Language } from '../types';

export const translations = {
  zh: {
    // Navigation
    home: '首页',
    divination: '占卜',
    profile: '个人中心',
    logout: '退出登录',
    login: '登录',
    register: '注册',
    
    // Auth
    email: '邮箱',
    password: '密码',
    confirmPassword: '确认密码',
    name: '名称',
    forgotPassword: '忘记密码？',
    resetPassword: '重置密码',
    rememberMe: '记住我',
    loginWithEmail: '邮箱登录',
    loginWithGoogle: 'Google登录',
    loginWithApple: 'Apple登录',
    loginWithFacebook: 'Facebook登录',
    noAccount: '还没有账号？',
    haveAccount: '已有账号？',
    registerNow: '立即注册',
    loginNow: '立即登录',
    
    // Profile
    myCredits: '我的积分',
    divinationHistory: '占卜记录',
    accountInfo: '账号信息',
    recharge: '充值',
    language: '语言',
    aboutUs: '关于我们',
    help: '帮助',
    
    // Divination
    askQuestion: '请输入您的问题',
    questionPlaceholder: '例如：我的事业发展如何？',
    startDivination: '开始占卜',
    drawCards: '抽取卡牌',
    viewResult: '查看结果',
    insufficient: '积分不足',
    costPerReading: '每次占卜消耗',
    credits: '积分',
    
    // Daily Fortune
    dailyFortune: '每日运势',
    todayMessage: '今日寄语',
    getFortune: '免费抽取',
    
    // Showcase
    showcaseTitle: '占卜案例',
    showcaseSubtitle: '看看其他人的占卜体验',
    userFeedback: '用户反馈',
    
    // Recharge
    selectPackage: '选择积分套餐',
    purchaseNow: '立即购买',
    popular: '最受欢迎',
    
    // Common
    loading: '加载中...',
    error: '错误',
    success: '成功',
    confirm: '确认',
    cancel: '取消',
    save: '保存',
    back: '返回',
    
    // Messages
    loginSuccess: '登录成功！',
    logoutSuccess: '已退出登录',
    registerSuccess: '注册成功！',
    divinationSuccess: '占卜完成！',
    insufficientCredits: '积分不足，请先充值',
    questionRequired: '请输入问题',
    
    // App Title
    appTitle: '紫微斗数占卜',
    appSubtitle: '探索命运的奥秘',
  },
  en: {
    // Navigation
    home: 'Home',
    divination: 'Divination',
    profile: 'Profile',
    logout: 'Logout',
    login: 'Login',
    register: 'Register',
    
    // Auth
    email: 'Email',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    name: 'Name',
    forgotPassword: 'Forgot Password?',
    resetPassword: 'Reset Password',
    rememberMe: 'Remember Me',
    loginWithEmail: 'Login with Email',
    loginWithGoogle: 'Login with Google',
    loginWithApple: 'Login with Apple',
    loginWithFacebook: 'Login with Facebook',
    noAccount: "Don't have an account?",
    haveAccount: 'Already have an account?',
    registerNow: 'Register Now',
    loginNow: 'Login Now',
    
    // Profile
    myCredits: 'My Credits',
    divinationHistory: 'Divination History',
    accountInfo: 'Account Info',
    recharge: 'Recharge',
    language: 'Language',
    aboutUs: 'About Us',
    help: 'Help',
    
    // Divination
    askQuestion: 'Enter Your Question',
    questionPlaceholder: 'e.g., How will my career develop?',
    startDivination: 'Start Divination',
    drawCards: 'Draw Cards',
    viewResult: 'View Result',
    insufficient: 'Insufficient Credits',
    costPerReading: 'Cost per reading',
    credits: 'credits',
    
    // Daily Fortune
    dailyFortune: 'Daily Fortune',
    todayMessage: "Today's Message",
    getFortune: 'Get Free Fortune',
    
    // Showcase
    showcaseTitle: 'Showcase',
    showcaseSubtitle: 'See what others have experienced',
    userFeedback: 'User Feedback',
    
    // Recharge
    selectPackage: 'Select Credit Package',
    purchaseNow: 'Purchase Now',
    popular: 'Most Popular',
    
    // Common
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    confirm: 'Confirm',
    cancel: 'Cancel',
    save: 'Save',
    back: 'Back',
    
    // Messages
    loginSuccess: 'Login successful!',
    logoutSuccess: 'Logged out',
    registerSuccess: 'Registration successful!',
    divinationSuccess: 'Divination complete!',
    insufficientCredits: 'Insufficient credits, please recharge',
    questionRequired: 'Please enter a question',
    
    // App Title
    appTitle: 'Ziwei Doushu Divination',
    appSubtitle: 'Explore the Mysteries of Fate',
  },
};

export type TranslationKey = keyof typeof translations.zh;

export function getTranslation(key: TranslationKey, lang: Language): string {
  return translations[lang][key] || key;
}
