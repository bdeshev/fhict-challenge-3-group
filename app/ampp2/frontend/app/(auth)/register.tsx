import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import {
  TerminalButton,
  TerminalInput,
  TerminalScreen,
  TerminalText,
  useTerminalScreen,
} from '../../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'registration failed';
}

function RegisterCredentialsContent({ username }: { username: string }) {
  const router = useRouter();
  const { register } = useAuth();
  const { skipVersion } = useTerminalScreen();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [promptComplete, setPromptComplete] = useState(false);
  const [emailComplete, setEmailComplete] = useState(false);
  const [passwordComplete, setPasswordComplete] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('! a valid email address is required');
      return;
    }
    if (password.length < 8) {
      setError('! password must be at least 8 characters long');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await register(username, normalizedEmail, password);
    } catch (caught) {
      setError(`! ${messageFrom(caught)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <TerminalButton label="back" align="left" onPress={() => router.back()} />
      <TerminalText
        text="system >> input required: credentials"
        onComplete={() => setPromptComplete(true)}
      />
      {promptComplete ? (
        <TerminalInput
          prefix=">> user.email = "
          value={email}
          onChangeText={(value) => {
            setEmail(value.toLowerCase());
            setError('');
          }}
          onPrefixComplete={() => setEmailComplete(true)}
          typewriterPrefix={skipVersion === 0}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
          accessibilityLabel="email"
        />
      ) : null}
      {emailComplete ? (
        <TerminalInput
          prefix=">> user.password = "
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError('');
          }}
          onPrefixComplete={() => setPasswordComplete(true)}
          typewriterPrefix={skipVersion === 0}
          secureTextEntry
          autoComplete="new-password"
          returnKeyType="done"
          onSubmitEditing={submit}
          accessibilityLabel="password"
        />
      ) : null}
      {error ? (
        <TerminalText text={error} color="red" />
      ) : null}
      <View style={styles.spacer} />
      {passwordComplete ? (
        <TerminalButton
          label="continue"
          align="right"
          loading={loading}
          onPress={submit}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

export default function RegisterCredentials() {
  const params = useLocalSearchParams<{ username?: string }>();
  const username = typeof params.username === 'string' ? params.username.trim().toLowerCase() : '';

  if (username.length < 3 || username.length > 50) {
    return <Redirect href={'/(auth)/register-name' as any} />;
  }

  return (
    <TerminalScreen>
      <RegisterCredentialsContent username={username} />
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  spacer: {
    flex: 1,
  },
});
