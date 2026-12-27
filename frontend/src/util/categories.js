export const EVENT_CATEGORIES = [
  { value: 'music', label: 'Music' },
  { value: 'technology', label: 'Technology' },
  { value: 'sports', label: 'Sports' },
  { value: 'education', label: 'Education' },
  { value: 'community', label: 'Community' },
  { value: 'arts', label: 'Arts' }
];

export function getCategoryLabel(category) {
  return EVENT_CATEGORIES.find((option) => option.value === category)?.label ?? 'Community';
}
