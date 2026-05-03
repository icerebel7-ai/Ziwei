# Divination Error Fix Documentation

## Problem
`TypeError: drawnCards.map is not a function` occurred in DivinationPage.tsx at line 222.

## Root Cause
The server returns `cards` as an object with three properties:
```javascript
{
  cards: {
    mainStar: { id, name, nameEn, category, element, reversed },
    auxiliaryStar: { id, name, nameEn, category, element, reversed },
    twelveStage: { id, name, nameEn, order, energy, reversed }
  },
  result: "...",
  remainingPoints: 90
}
```

But the frontend was trying to use `.map()` on it, expecting an array.

## Solution

### 1. Updated State Type
Changed from array to object:
```typescript
// Before
const [drawnCards, setDrawnCards] = useState<any[]>([]);

// After
const [drawnCards, setDrawnCards] = useState<any>(null);
```

### 2. Updated Reset Logic
```typescript
// Before
setDrawnCards([]);

// After
setDrawnCards(null);
```

### 3. Updated Rendering Logic
Convert object to array when rendering:
```typescript
{drawnCards && [
  { ...drawnCards.mainStar, type: '主星 Main Star' },
  { ...drawnCards.auxiliaryStar, type: '辅星 Auxiliary Star' },
  { ...drawnCards.twelveStage, type: '十二长生 Twelve Stage' }
].map((card, index) => (
  <motion.div key={index}>
    <DivinationCard card={card} />
  </motion.div>
))}
```

### 4. Updated DivinationCard Component
Added support for:
- `type` field (Main Star, Auxiliary Star, Twelve Stage)
- `reversed` field (正位/逆位)
- Fallback description when description is missing

```typescript
interface DivinationCardProps {
  card: {
    id: string;
    name: string;
    description: string;
    element?: string;
    type?: string;      // NEW
    reversed?: boolean; // NEW
  };
}
```

## Card Structure

### Main Star (主星)
- 39 types × 2 (正/逆) = 78 variations
- Fields: id, name, nameEn, category, element, reversed
- Example: { id: 'ziwei', name: '紫微', nameEn: 'Emperor', element: '土', reversed: false }

### Auxiliary Star (辅星)
- 19 types × 2 (正/逆) = 38 variations
- Fields: id, name, nameEn, power, reversed
- Example: { id: 'zuofu', name: '左辅', nameEn: 'Left Assistant', power: 'support', reversed: true }

### Twelve Stage (十二长生)
- 12 types × 2 (正/逆) = 24 variations
- Fields: id, name, nameEn, order, energy, reversed
- Example: { id: 'changsheng', name: '长生', nameEn: 'Longevity', order: 1, energy: 'growing', reversed: false }

## Data Flow

1. **User submits question** → Frontend
2. **Frontend sends request** → Backend `/divination/draw`
3. **Backend draws cards** → `drawDivinationCards()` returns object
4. **Backend gets RAG knowledge** → Queries card knowledge base
5. **Backend generates result** → AI interprets with RAG
6. **Backend returns response** → { cards: {...}, result: "...", remainingPoints: 90 }
7. **Frontend receives data** → `setDrawnCards(data.cards)` (object, not array!)
8. **Frontend renders cards** → Converts object to array for mapping

## Testing Checklist

- [x] Fix state type from array to object
- [x] Fix reset logic to use null instead of []
- [x] Convert cards object to array when rendering
- [x] Add type labels (主星/辅星/十二长生)
- [x] Add reversed status display
- [x] Handle missing description gracefully

## Visual Enhancements

1. **Card Type Label**: Shows "主星 Main Star", etc.
2. **Reversed Status**: Shows "逆位 (Reversed)" in yellow
3. **Element Badge**: Shows element (土/木/火/金/水)
4. **Animated Reveal**: Cards flip in with delay

## Next Steps

1. Test divination flow end-to-end
2. Verify card knowledge base integration
3. Confirm RAG system works correctly
4. Add more card variations to knowledge base
5. Optimize AI prompt for better results
