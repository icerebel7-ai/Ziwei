import { Context } from 'npm:hono';
import * as kv from './kv_store.tsx';
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

// Middleware to check admin access
export async function checkAdminAccess(c: Context) {
  const accessToken = c.req.header('Authorization')?.split(' ')[1];
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);

  if (!user?.id || error) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  // Check if user is admin (customize this logic as needed)
  // For now, check if email contains 'admin'
  if (!user.email?.includes('admin')) {
    return c.json({ error: 'Admin access required' }, 403);
  }

  return { user };
}

// Case Management
export async function getCases(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const cases = await kv.getByPrefix('admin:case:');
    return c.json({ cases });
  } catch (error: any) {
    console.error('Get cases error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function createCase(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const caseId = `admin:case:${Date.now()}`;
    const caseData = {
      id: caseId,
      ...body,
      createdAt: new Date().toISOString(),
    };
    await kv.set(caseId, caseData);
    return c.json({ success: true, case: caseData });
  } catch (error: any) {
    console.error('Create case error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function updateCase(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const existingCase = await kv.get(id);
    
    if (!existingCase) {
      return c.json({ error: 'Case not found' }, 404);
    }

    const updatedCase = {
      ...existingCase,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    await kv.set(id, updatedCase);
    return c.json({ success: true, case: updatedCase });
  } catch (error: any) {
    console.error('Update case error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function deleteCase(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    await kv.del(id);
    return c.json({ success: true });
  } catch (error: any) {
    console.error('Delete case error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// Reorder cases
export async function reorderCase(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const { direction } = await c.req.json();
    const allCases = await kv.getByPrefix('admin:case:');
    
    // Sort by displayOrder
    const sortedCases = allCases.sort((a, b) => {
      const orderA = a.displayOrder ?? 9999;
      const orderB = b.displayOrder ?? 9999;
      if (orderA !== orderB) return orderA - orderB;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

    const currentIndex = sortedCases.findIndex((c) => c.id === id);
    
    if (currentIndex === -1) {
      return c.json({ error: 'Case not found' }, 404);
    }

    if (direction === 'up' && currentIndex > 0) {
      // Swap with previous item
      const temp = sortedCases[currentIndex - 1].displayOrder ?? (currentIndex - 1);
      sortedCases[currentIndex - 1].displayOrder = sortedCases[currentIndex].displayOrder ?? currentIndex;
      sortedCases[currentIndex].displayOrder = temp;
      
      await kv.set(sortedCases[currentIndex - 1].id, sortedCases[currentIndex - 1]);
      await kv.set(sortedCases[currentIndex].id, sortedCases[currentIndex]);
    } else if (direction === 'down' && currentIndex < sortedCases.length - 1) {
      // Swap with next item
      const temp = sortedCases[currentIndex + 1].displayOrder ?? (currentIndex + 1);
      sortedCases[currentIndex + 1].displayOrder = sortedCases[currentIndex].displayOrder ?? currentIndex;
      sortedCases[currentIndex].displayOrder = temp;
      
      await kv.set(sortedCases[currentIndex + 1].id, sortedCases[currentIndex + 1]);
      await kv.set(sortedCases[currentIndex].id, sortedCases[currentIndex]);
    }

    return c.json({ success: true });
  } catch (error: any) {
    console.error('Reorder case error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// Fortune Management
export async function getFortunes(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const fortunes = await kv.getByPrefix('daily:fortune:');
    return c.json({ fortunes });
  } catch (error: any) {
    console.error('Get fortunes error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function saveFortune(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const { date, message, messageEn } = await c.req.json();
    const fortuneKey = `daily:fortune:${date}`;
    const fortuneData = { date, message, messageEn };
    await kv.set(fortuneKey, fortuneData);
    return c.json({ success: true, fortune: fortuneData });
  } catch (error: any) {
    console.error('Save fortune error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// User Management
export async function getUsers(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const users = await kv.getByPrefix('user:');
    // Filter to only get profile objects
    const profiles = users.filter((item: any) => item.email);
    return c.json({ users: profiles });
  } catch (error: any) {
    console.error('Get users error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function adjustUserPoints(c: Context, userId: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const { points } = await c.req.json();
    const profile = await kv.get(`user:${userId}:profile`);
    
    if (!profile) {
      return c.json({ error: 'User not found' }, 404);
    }

    profile.points = (profile.points || 0) + points;
    await kv.set(`user:${userId}:profile`, profile);

    // Log the adjustment
    const logKey = `admin:points:${userId}:${Date.now()}`;
    await kv.set(logKey, {
      userId,
      adjustment: points,
      newBalance: profile.points,
      timestamp: new Date().toISOString(),
    });

    return c.json({ success: true, newBalance: profile.points });
  } catch (error: any) {
    console.error('Adjust points error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// Card Knowledge Management
export async function getCardKnowledge(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const knowledge = await kv.getByPrefix('admin:knowledge:');
    return c.json({ knowledge });
  } catch (error: any) {
    console.error('Get knowledge error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function createCardKnowledge(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const knowledgeId = `admin:knowledge:${body.cardId}:${body.isReversed ? 'r' : 'u'}:${Date.now()}`;
    const knowledgeData = {
      id: knowledgeId,
      ...body,
      createdAt: new Date().toISOString(),
    };
    await kv.set(knowledgeId, knowledgeData);
    return c.json({ success: true, knowledge: knowledgeData });
  } catch (error: any) {
    console.error('Create knowledge error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function updateCardKnowledge(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const existingKnowledge = await kv.get(id);
    
    if (!existingKnowledge) {
      return c.json({ error: 'Knowledge not found' }, 404);
    }

    const updatedKnowledge = {
      ...existingKnowledge,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    await kv.set(id, updatedKnowledge);
    return c.json({ success: true, knowledge: updatedKnowledge });
  } catch (error: any) {
    console.error('Update knowledge error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// Prompt Management
export async function getPrompts(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const prompts = await kv.getByPrefix('admin:prompt:');
    return c.json({ prompts });
  } catch (error: any) {
    console.error('Get prompts error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function createPrompt(c: Context) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const promptId = `admin:prompt:${Date.now()}`;
    
    // If this is set as active, deactivate all other prompts
    if (body.isActive) {
      const allPrompts = await kv.getByPrefix('admin:prompt:');
      for (const prompt of allPrompts) {
        if (prompt.isActive) {
          await kv.set(prompt.id, { ...prompt, isActive: false });
        }
      }
    }

    const promptData = {
      id: promptId,
      ...body,
      createdAt: new Date().toISOString(),
    };
    await kv.set(promptId, promptData);
    return c.json({ success: true, prompt: promptData });
  } catch (error: any) {
    console.error('Create prompt error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function updatePrompt(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const body = await c.req.json();
    const existingPrompt = await kv.get(id);
    
    if (!existingPrompt) {
      return c.json({ error: 'Prompt not found' }, 404);
    }

    // If this is set as active, deactivate all other prompts
    if (body.isActive) {
      const allPrompts = await kv.getByPrefix('admin:prompt:');
      for (const prompt of allPrompts) {
        if (prompt.id !== id && prompt.isActive) {
          await kv.set(prompt.id, { ...prompt, isActive: false });
        }
      }
    }

    const updatedPrompt = {
      ...existingPrompt,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    await kv.set(id, updatedPrompt);
    return c.json({ success: true, prompt: updatedPrompt });
  } catch (error: any) {
    console.error('Update prompt error:', error);
    return c.json({ error: error.message }, 500);
  }
}

export async function activatePrompt(c: Context, id: string) {
  const authResult = await checkAdminAccess(c);
  if ('error' in authResult) return authResult;

  try {
    const prompt = await kv.get(id);
    
    if (!prompt) {
      return c.json({ error: 'Prompt not found' }, 404);
    }

    // Deactivate all other prompts
    const allPrompts = await kv.getByPrefix('admin:prompt:');
    for (const p of allPrompts) {
      if (p.id !== id && p.isActive) {
        await kv.set(p.id, { ...p, isActive: false });
      }
    }

    // Activate this prompt
    prompt.isActive = true;
    await kv.set(id, prompt);
    
    return c.json({ success: true, prompt });
  } catch (error: any) {
    console.error('Activate prompt error:', error);
    return c.json({ error: error.message }, 500);
  }
}

// Get active prompt for divination
export async function getActivePrompt() {
  try {
    const prompts = await kv.getByPrefix('admin:prompt:');
    const activePrompt = prompts.find((p: any) => p.isActive);
    return activePrompt || null;
  } catch (error) {
    console.error('Get active prompt error:', error);
    return null;
  }
}

// Get card knowledge for RAG
export async function getCardKnowledgeByCard(cardId: string, isReversed: boolean) {
  try {
    const allKnowledge = await kv.getByPrefix(`admin:knowledge:${cardId}:`);
    const filtered = allKnowledge.filter((k: any) => k.isReversed === isReversed);
    return filtered[0] || null;
  } catch (error) {
    console.error('Get card knowledge error:', error);
    return null;
  }
}