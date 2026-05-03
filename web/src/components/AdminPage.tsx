import { useState } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { CaseManagement } from './admin/CaseManagement';
import { FortuneManagement } from './admin/FortuneManagement';
import { UserManagement } from './admin/UserManagement';
import { CardKnowledge } from './admin/CardKnowledge';
import { PromptManagement } from './admin/PromptManagement';
import { 
  LayoutDashboard, 
  FileText, 
  Calendar, 
  Users, 
  BookOpen, 
  MessageSquare,
  LogOut,
  Sparkles
} from 'lucide-react';
import { useLanguage } from './LanguageContext';

interface AdminPageProps {
  user: any;
  onLogout: () => void;
}

export function AdminPage({ user, onLogout }: AdminPageProps) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-900 to-blue-900">
      {/* Header */}
      <div className="bg-black/30 backdrop-blur-sm border-b border-white/10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Sparkles className="w-8 h-8 text-purple-300" />
              <div>
                <h1 className="text-white text-xl">
                  紫微斗数运营后台 / Admin Dashboard
                </h1>
                <p className="text-white/60 text-sm">{user.email}</p>
              </div>
            </div>
            <Button onClick={onLogout} variant="outline" className="gap-2">
              <LogOut className="w-4 h-4" />
              Logout
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-white/10 border border-white/20">
            <TabsTrigger value="overview" className="gap-2">
              <LayoutDashboard className="w-4 h-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="cases" className="gap-2">
              <FileText className="w-4 h-4" />
              Cases
            </TabsTrigger>
            <TabsTrigger value="fortune" className="gap-2">
              <Calendar className="w-4 h-4" />
              Fortune
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-2">
              <Users className="w-4 h-4" />
              Users
            </TabsTrigger>
            <TabsTrigger value="knowledge" className="gap-2">
              <BookOpen className="w-4 h-4" />
              Knowledge
            </TabsTrigger>
            <TabsTrigger value="prompts" className="gap-2">
              <MessageSquare className="w-4 h-4" />
              Prompts
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <FileText className="w-5 h-5 text-blue-300" />
                    案例展示管理
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-white/70 text-sm mb-4">
                    管理网站首页展示的占卜案例，包括问题、结果和用户评价
                  </p>
                  <Button 
                    onClick={() => setActiveTab('cases')} 
                    className="w-full"
                    variant="outline"
                  >
                    Manage Cases
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-green-300" />
                    今日运势配置
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-white/70 text-sm mb-4">
                    配置每日运势信息，为用户提供当天的运势提示和建议
                  </p>
                  <Button 
                    onClick={() => setActiveTab('fortune')} 
                    className="w-full"
                    variant="outline"
                  >
                    Manage Fortune
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-yellow-300" />
                    用户积分管理
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-white/70 text-sm mb-4">
                    查看用户列表，调整用户积分余额，处理积分相关问题
                  </p>
                  <Button 
                    onClick={() => setActiveTab('users')} 
                    className="w-full"
                    variant="outline"
                  >
                    Manage Users
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-purple-300" />
                    卡牌知识库
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-white/70 text-sm mb-4">
                    管理每张卡牌的详细解读，包括事业、感情、财运、健康等方面
                  </p>
                  <Button 
                    onClick={() => setActiveTab('knowledge')} 
                    className="w-full"
                    variant="outline"
                  >
                    Manage Knowledge
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-pink-300" />
                    占卜提示词
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-white/70 text-sm mb-4">
                    配置AI占卜解读的提示词模板，优化占卜结果质量
                  </p>
                  <Button 
                    onClick={() => setActiveTab('prompts')} 
                    className="w-full"
                    variant="outline"
                  >
                    Manage Prompts
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white/10 border-white/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-cyan-300" />
                    系统状态
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-white/70">系统状态</span>
                      <span className="text-green-300">正常运行</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-white/70">数据库</span>
                      <span className="text-green-300">已连接</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-white/70">AI服务</span>
                      <span className="text-green-300">可用</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="bg-white/10 border-white/20 mt-6">
              <CardHeader>
                <CardTitle className="text-white">快速指南 / Quick Guide</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-white/70 text-sm">
                  <div>
                    <strong className="text-white">1. 配置卡牌知识库：</strong> 
                    首先在"Knowledge"标签页中添加每张卡牌的详细解读，这是RAG系统的基础数据。
                  </div>
                  <div>
                    <strong className="text-white">2. 设置占卜提示词：</strong> 
                    在"Prompts"标签页中配置AI占卜的提示词模板，系统会自动将卡牌知识库注入提示词。
                  </div>
                  <div>
                    <strong className="text-white">3. 添加案例展示：</strong> 
                    在"Cases"标签页中添加优秀的占卜案例，展示在首页吸引用户。
                  </div>
                  <div>
                    <strong className="text-white">4. 配置每日运势：</strong> 
                    在"Fortune"标签页中可以提前配置未来几天的运势信息。
                  </div>
                  <div>
                    <strong className="text-white">5. 管理用户积分：</strong> 
                    在"Users"标签页中可以查看用户列表，并为用户调整积分余额。
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="cases">
            <CaseManagement accessToken={user.accessToken} />
          </TabsContent>

          <TabsContent value="fortune">
            <FortuneManagement accessToken={user.accessToken} />
          </TabsContent>

          <TabsContent value="users">
            <UserManagement accessToken={user.accessToken} />
          </TabsContent>

          <TabsContent value="knowledge">
            <CardKnowledge accessToken={user.accessToken} />
          </TabsContent>

          <TabsContent value="prompts">
            <PromptManagement accessToken={user.accessToken} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
