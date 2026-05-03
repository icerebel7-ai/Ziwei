import { createContext, useContext, useState, ReactNode } from 'react';

type Language = 'zh' | 'en';

const translations = {
  zh: {
    // Auth
    login: '登录',
    register: '注册',
    email: '邮箱',
    password: '密码',
    confirmPassword: '确认密码',
    name: '姓名',
    forgotPassword: '忘记密码？',
    resetPassword: '重置密码',
    orLoginWith: '或使用以下方式登录',
    rememberMe: '记住我',
    noAccount: '还没有账号？',
    hasAccount: '已有账号？',
    signUp: '注册',
    signIn: '登录',
    
    // Navigation
    home: '首页',
    divination: '占卜',
    profile: '个人中心',
    recharge: '充值',
    logout: '退出登录',
    back: '返回',
    
    // Home
    ziWeiDivination: '紫微斗数占卜',
    startDivination: '开始占卜',
    dailyFortune: '每日运势',
    exampleCases: '案例展示',
    todayFortune: '今日运势',
    drawDailyCard: '免费抽取今日寄语',
    viewMore: '查看更多',
    
    // Divination
    enterQuestion: '请输入您的问题',
    questionPlaceholder: '请详细描述您想要占卜的问题...',
    drawCards: '抽取卡牌',
    drawing: '抽取中...',
    analyzing: '正在解读...',
    yourQuestion: '您的问题',
    drawnCards: '抽取的卡牌',
    divinationResult: '占卜结果',
    saveResult: '保存结果',
    drawAgain: '再次占卜',
    insufficientPoints: '积分不足',
    pointsRequired: '本次占卜需要',
    points: '积分',
    currentPoints: '当前积分',
    goRecharge: '前往充值',
    
    // Profile
    myProfile: '个人中心',
    accountInfo: '账号信息',
    pointsBalance: '积分余额',
    divinationHistory: '占卜记录',
    loginInfo: '登录信息',
    accountRecharge: '账号充值',
    languageSwitch: '语言切换',
    aboutUs: '关于我们',
    help: '帮助',
    noHistory: '暂无占卜记录',
    
    // Recharge
    selectPackage: '选择积分套餐',
    package: '套餐',
    pay: '支付',
    paymentSuccess: '支付成功',
    paymentFailed: '支付失败',
    
    // Cards
    cardNames: {
      emperor: '紫微星',
      general: '天机星',
      treasury: '太阳星',
      scholar: '武曲星',
      minister: '天同星',
      assistant: '廉贞星',
      messenger: '天府星',
      wealth: '太阴星',
      blessing: '贪狼星',
      power: '巨门星',
      fame: '天相星',
      longevity: '天梁星',
      career: '七杀星',
      relationship: '破军星',
    },
    
    // Common
    loading: '加载中...',
    submit: '提交',
    cancel: '取消',
    confirm: '确认',
    success: '成功',
    error: '错误',
    date: '日期',
    time: '时间',
  },
  en: {
    // Auth
    login: 'Login',
    register: 'Register',
    email: 'Email',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    name: 'Name',
    forgotPassword: 'Forgot Password?',
    resetPassword: 'Reset Password',
    orLoginWith: 'Or login with',
    rememberMe: 'Remember Me',
    noAccount: "Don't have an account?",
    hasAccount: 'Already have an account?',
    signUp: 'Sign Up',
    signIn: 'Sign In',
    
    // Navigation
    home: 'Home',
    divination: 'Divination',
    profile: 'Profile',
    recharge: 'Recharge',
    logout: 'Logout',
    back: 'Back',
    
    // Home
    ziWeiDivination: 'Zi Wei Dou Shu Divination',
    startDivination: 'Start Divination',
    dailyFortune: 'Daily Fortune',
    exampleCases: 'Example Cases',
    todayFortune: "Today's Fortune",
    drawDailyCard: 'Draw Daily Message',
    viewMore: 'View More',
    
    // Divination
    enterQuestion: 'Enter Your Question',
    questionPlaceholder: 'Please describe your question in detail...',
    drawCards: 'Draw Cards',
    drawing: 'Drawing...',
    analyzing: 'Analyzing...',
    yourQuestion: 'Your Question',
    drawnCards: 'Drawn Cards',
    divinationResult: 'Divination Result',
    saveResult: 'Save Result',
    drawAgain: 'Divine Again',
    insufficientPoints: 'Insufficient Points',
    pointsRequired: 'This divination requires',
    points: 'points',
    currentPoints: 'Current Points',
    goRecharge: 'Go to Recharge',
    
    // Profile
    myProfile: 'My Profile',
    accountInfo: 'Account Info',
    pointsBalance: 'Points Balance',
    divinationHistory: 'Divination History',
    loginInfo: 'Login Info',
    accountRecharge: 'Account Recharge',
    languageSwitch: 'Language Switch',
    aboutUs: 'About Us',
    help: 'Help',
    noHistory: 'No divination history',
    
    // Recharge
    selectPackage: 'Select Points Package',
    package: 'Package',
    pay: 'Pay',
    paymentSuccess: 'Payment Successful',
    paymentFailed: 'Payment Failed',
    
    // Cards
    cardNames: {
      emperor: 'Emperor Star',
      general: 'General Star',
      treasury: 'Sun Star',
      scholar: 'Scholar Star',
      minister: 'Minister Star',
      assistant: 'Assistant Star',
      messenger: 'Messenger Star',
      wealth: 'Moon Star',
      blessing: 'Blessing Star',
      power: 'Power Star',
      fame: 'Fame Star',
      longevity: 'Longevity Star',
      career: 'Career Star',
      relationship: 'Relationship Star',
    },
    
    // Common
    loading: 'Loading...',
    submit: 'Submit',
    cancel: 'Cancel',
    confirm: 'Confirm',
    success: 'Success',
    error: 'Error',
    date: 'Date',
    time: 'Time',
  },
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('zh');

  const t = (key: string): string => {
    const keys = key.split('.');
    let value: any = translations[language];
    
    for (const k of keys) {
      value = value?.[k];
    }
    
    return value || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return context;
}
