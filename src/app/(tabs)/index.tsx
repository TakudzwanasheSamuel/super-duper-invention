import React, { useEffect } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import TransactionList from '@/components/TransactionList';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import BudgetSummary from '@/components/BudgetSummary';
import { Colors, Fonts, FontSize } from '@/constants/theme';
import { useUserStore } from '@/store/useUserStore';

export default function HomeScreen() {
  const { transactions, fetchTransactions } = useTransactionStore();
  const { fetchCategories } = useCategoryStore();
  const { userName } = useUserStore();

  useEffect(() => {
    fetchTransactions();
    fetchCategories();
  }, [fetchTransactions, fetchCategories]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Image
            source={require('../../../assets/images/logo.png')}
            style={styles.logo}
            contentFit="contain"
          />
          <Text style={styles.greetingText}>Hi, {userName || 'there'}</Text>
          <Text style={styles.greetingSubText}>Here’s your financial overview.</Text>
        </View>

        <BudgetSummary />
        <TransactionList transactions={transactions} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
    paddingTop: 12,
  },
  logo: {
    width: 88,
    height: 88,
  },
  greetingText: {
    fontFamily: Fonts.heading,
    fontSize: FontSize.lg,
    color: '#F9FAFB',
    fontWeight: '700',
    marginTop: 12,
  },
  greetingSubText: {
    fontFamily: Fonts.body,
    fontSize: FontSize.base,
    color: '#9CA3AF',
    marginTop: 4,
  },
});
