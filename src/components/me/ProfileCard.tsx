import React, { useState } from 'react';
import { View } from 'react-native';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { useUserStore } from '@/store/useUserStore';
import { AppText, Button, Card, TextField, useToast } from '@/components/ui';
import { makeStyles } from '@/theme';

const db = openLegacyDatabase('dark-luxury.db');

/** Upserts the single users row so a missing row can't revert the name to "Guest". */
export function saveUserName(name: string, primaryCurrency: 'USD' | 'ZiG') {
  db.transaction(tx => {
    tx.executeSql('SELECT id FROM users ORDER BY id DESC LIMIT 1', [], (_, { rows }) => {
      if (rows._array.length > 0) {
        tx.executeSql('UPDATE users SET userName = ? WHERE id = ?', [name, rows._array[0].id]);
      } else {
        tx.executeSql('INSERT INTO users (userName, primaryCurrency) VALUES (?, ?)', [name, primaryCurrency]);
      }
    });
  });
}

export function ProfileCard() {
  const styles = useStyles();
  const toast = useToast();
  const { userName, setUserName, primaryCurrency } = useUserStore();
  const [name, setName] = useState(userName);
  const [error, setError] = useState<string>();
  const dirty = name.trim() !== userName;

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name');
      return;
    }
    setError(undefined);
    setUserName(trimmed);
    saveUserName(trimmed, primaryCurrency);
    toast.show({ message: `Nice to meet you, ${trimmed}` });
  };

  return (
    <Card>
      <View style={styles.body}>
        <AppText variant="heading">Profile</AppText>
        <TextField
          label="Your name"
          value={name}
          onChangeText={t => {
            setName(t);
            setError(undefined);
          }}
          error={error}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <Button label="Save name" size="sm" onPress={save} disabled={!dirty} style={styles.button} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  button: { alignSelf: 'flex-start' },
}));
