import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { useCategoryStore } from '@/store/useCategoryStore';
import type { CategoryRow } from '@/api/db';
import { CategoryIconOptions, DEFAULT_CATEGORY_ICON, getDefaultIconForCategory } from '@/constants/categories';

type Editing = CategoryRow | { id: null; type: 'income' | 'expense' } | null;

export default function CategoryManager() {
  const t = useTheme();
  const styles = useStyles();
  const categories = useCategoryStore(s => s.categories);
  const [editing, setEditing] = useState<Editing>(null);

  const group = (type: 'expense' | 'income') => (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <AppText variant="overline" tone="faint">
          {type === 'expense' ? 'Spending' : 'Income'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`New ${type} category`}
          onPress={() => setEditing({ id: null, type })}
          hitSlop={8}
        >
          <AppText variant="caption" tone="primary">
            + New
          </AppText>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {categories
          .filter(c => c.type === type)
          .map(c => (
            <Pressable
              key={c.id}
              testID={`cat-${c.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${c.name}`}
              onPress={() => setEditing(c)}
              style={styles.pill}
            >
              <MaterialIcons
                name={(c.icon_name || DEFAULT_CATEGORY_ICON) as any}
                size={16}
                color={type === 'income' ? t.colors.success : t.colors.primary}
              />
              <AppText variant="caption">{c.name}</AppText>
            </Pressable>
          ))}
      </View>
    </View>
  );

  return (
    <View style={styles.wrap}>
      <AppText variant="caption" tone="muted">
        Tap a category to rename it, change its icon or remove it.
      </AppText>
      {group('expense')}
      {group('income')}
      <CategorySheet editing={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

function CategorySheet({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { addCategory, updateCategory, deleteCategory } = useCategoryStore();
  const [name, setName] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [icon, setIcon] = useState(DEFAULT_CATEGORY_ICON);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lastKey, setLastKey] = useState<string | null>(null);

  const existing = editing && editing.id != null ? (editing as CategoryRow) : null;
  const key = editing ? `${editing.id ?? 'new'}-${editing.type}` : null;
  if (key !== lastKey) {
    setLastKey(key);
    setName(existing?.name ?? '');
    setType(editing?.type ?? 'expense');
    setIcon(existing?.icon_name || DEFAULT_CATEGORY_ICON);
    setError(undefined);
    setConfirmDelete(false);
  }

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name');
    const finalIcon = icon !== DEFAULT_CATEGORY_ICON ? icon : getDefaultIconForCategory(trimmed);
    if (existing) updateCategory({ ...existing, name: trimmed, type, icon_name: finalIcon });
    else addCategory(trimmed, type, finalIcon);
    toast.show({ message: existing ? 'Category updated' : `${trimmed} added` });
    onClose();
  };

  const del = () => {
    if (!existing) return;
    if (!confirmDelete) return setConfirmDelete(true);
    deleteCategory(existing.id);
    toast.show({ message: `${existing.name} deleted`, tone: 'info' });
    onClose();
  };

  return (
    <Sheet
      visible={editing != null}
      title={existing ? 'Edit category' : 'New category'}
      onClose={onClose}
      footer={
        <>
          <Button label={existing ? 'Save' : 'Create category'} size="lg" fullWidth onPress={save} />
          {existing ? (
            <Button
              label={confirmDelete ? 'Tap again to delete' : 'Delete category'}
              variant="danger"
              icon="trash-outline"
              fullWidth
              onPress={del}
              accessibilityHint="Past transactions keep their amount but become uncategorized"
            />
          ) : null}
        </>
      }
    >
      <TextField label="Name" value={name} onChangeText={v => (setName(v), setError(undefined))} error={error} maxLength={24} />
      <SegmentedControl
        segments={[
          { value: 'expense', label: 'Spending' },
          { value: 'income', label: 'Income' },
        ]}
        value={type}
        onChange={setType}
      />
      <AppText variant="caption" tone="muted">
        Icon
      </AppText>
      <View style={styles.icons}>
        {CategoryIconOptions.map(o => {
          const on = icon === o.name;
          return (
            <Pressable
              key={o.name}
              accessibilityRole="button"
              accessibilityLabel={`${o.label} icon`}
              accessibilityState={{ selected: on }}
              onPress={() => setIcon(o.name)}
              style={[styles.icon, on && { backgroundColor: t.colors.primary }]}
            >
              <MaterialIcons name={o.name as any} size={22} color={on ? t.colors.onPrimary : t.colors.text} />
            </Pressable>
          );
        })}
      </View>
      {confirmDelete ? (
        <View style={styles.warn}>
          <Ionicons name="warning-outline" size={16} color={t.colors.danger} />
          <AppText variant="caption" tone="danger" style={styles.flex}>
            Its transactions will stay but show as Uncategorized, and its budget is removed.
          </AppText>
        </View>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  group: { gap: t.spacing.sm },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surfaceRaised,
  },
  warn: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  flex: { flex: 1 },
}));
