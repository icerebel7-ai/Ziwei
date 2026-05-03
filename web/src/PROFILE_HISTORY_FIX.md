# Profile & History Cards Object Fix

## Problem
`TypeError: record.cards?.map is not a function` occurred in ProfilePage.tsx and DivinationHistory.tsx.

## Root Cause
Similar to the DivinationPage issue, the history records stored in the database have `cards` as an object:
```javascript
{
  question: "...",
  cards: {
    mainStar: { id, name, nameEn, reversed, ... },
    auxiliaryStar: { id, name, nameEn, reversed, ... },
    twelveStage: { id, name, nameEn, reversed, ... }
  },
  result: "...",
  timestamp: "..."
}
```

But the frontend components were expecting an array and trying to use `.map()` on the object.

## Files Fixed

### 1. ProfilePage.tsx (Line 203)
**Before:**
```typescript
{record.cards?.map((card: any, i: number) => (
  <span key={i} className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
    {card.name}
  </span>
))}
```

**After:**
```typescript
{record.cards && [
  record.cards.mainStar,
  record.cards.auxiliaryStar,
  record.cards.twelveStage
].filter(Boolean).map((card: any, i: number) => (
  <span key={i} className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
    {card.name} {card.reversed ? '⤵' : '⤴'}
  </span>
))}
```

### 2. DivinationHistory.tsx

**Interface Update:**
```typescript
interface DivinationRecord {
  id: string;
  question: string;
  cards: {
    mainStar: any;
    auxiliaryStar: any;
    twelveStage: any;
  };
  result: string;
  timestamp: string;
}
```

**Rendering Update (Line 110):**
```typescript
{record.cards && [
  record.cards.mainStar,
  record.cards.auxiliaryStar,
  record.cards.twelveStage
].filter(Boolean).map((card, idx) => (
  <span
    key={idx}
    className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-sm"
  >
    {card.name} {card.reversed ? '⤵' : '⤴'}
  </span>
))}
```

## Enhancements

### Visual Indicators for Reversed Cards
Added arrow symbols to indicate card orientation:
- ⤴ - 正位 (Upright)
- ⤵ - 逆位 (Reversed)

This provides quick visual feedback without cluttering the UI.

## Database Structure

### History Record Storage (in kv_store)
```javascript
Key: user:{userId}:history:{timestamp}
Value: {
  question: "用户问题",
  cards: {
    mainStar: { id, name, nameEn, category, element, reversed },
    auxiliaryStar: { id, name, nameEn, power, reversed },
    twelveStage: { id, name, nameEn, order, energy, reversed }
  },
  result: "AI解读结果",
  timestamp: "2025-11-29T..."
}
```

## Consistent Pattern Across App

All three locations now handle cards consistently:
1. **DivinationPage** - Displays current reading
2. **ProfilePage** - Shows history in profile
3. **DivinationHistory** - Full history view

Each converts the cards object to an array:
```typescript
[
  record.cards.mainStar,
  record.cards.auxiliaryStar,
  record.cards.twelveStage
].filter(Boolean).map(...)
```

The `.filter(Boolean)` ensures we handle any undefined/null values gracefully.

## Testing Checklist

- [x] Fix ProfilePage.tsx cards rendering
- [x] Fix DivinationHistory.tsx interface
- [x] Fix DivinationHistory.tsx cards rendering
- [x] Add reversed status indicators (⤵/⤴)
- [x] Ensure consistent pattern across all components
- [x] Add null/undefined safety with filter(Boolean)

## Related Files
- DivinationPage.tsx (already fixed)
- ProfilePage.tsx (fixed)
- DivinationHistory.tsx (fixed)
- /supabase/functions/server/index.tsx (database structure)
