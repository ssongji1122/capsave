import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '@/components/ScraveText';
import { useAuth } from '../contexts/AuthContext';
import { useState } from 'react';
import { useColorScheme } from '@/components/useColorScheme';
import { Colors } from '@/constants/Colors';
import { APP_NAME_KO, ACCOUNT_PLAN_LINE, LAUNCH_TAGLINE } from '@scrave/shared';

export default function LoginScreen() {
  const { signInWithGoogle, devSkipLogin } = useAuth();
  const [loading, setLoading] = useState(false);
  const colorScheme = useColorScheme() ?? 'dark';
  const colors = Colors[colorScheme];

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: colors.primary }]}>
          Scrave <Text style={[styles.titleKo, { color: colors.textSecondary }]}>{APP_NAME_KO}</Text>
        </Text>
        <Text style={[styles.subtitle, { color: colors.text }]}>{LAUNCH_TAGLINE}</Text>
        <Text style={[styles.freePlan, { color: colors.textSecondary }]}>{ACCOUNT_PLAN_LINE}</Text>

        <TouchableOpacity
          style={[styles.googleButton, { backgroundColor: colors.text }]}
          onPress={handleGoogle}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color={colors.background} />
          ) : (
            <Text style={[styles.googleButtonText, { color: colors.background }]}>Google로 시작하기</Text>
          )}
        </TouchableOpacity>

        {__DEV__ && (
          <TouchableOpacity
            style={[styles.devSkipButton, { borderColor: colors.border }]}
            onPress={devSkipLogin}
            activeOpacity={0.8}
          >
            <Text style={[styles.devSkipText, { color: colors.textTertiary }]}>[DEV] 로그인 건너뛰기</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  content: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  title: {
    fontSize: 36,
    fontFamily: 'SUIT-SemiBold',
    marginBottom: 4,
  },
  titleKo: {
    fontSize: 20,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 8,
  },
  freePlan: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 40,
  },
  googleButton: {
    width: '100%',
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleButtonText: {
    fontSize: 15,
    fontFamily: 'SUIT-SemiBold',
  },
  devSkipButton: {
    marginTop: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
  },
  devSkipText: {
    fontSize: 13,
  },
});
