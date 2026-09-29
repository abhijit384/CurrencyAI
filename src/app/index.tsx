import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { Screen } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { colors } from '@/theme';
export default function Index() { const { user, loading } = useAuth(); if (loading) return <Screen style={{ justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.emerald} /></Screen>; return <Redirect href={user ? '/(tabs)/home' : '/auth/welcome'} />; }
