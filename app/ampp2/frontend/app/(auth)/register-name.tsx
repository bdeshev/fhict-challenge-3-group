import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  TerminalButton,
  TerminalInput,
  TerminalScreen,
  TerminalText,
  useTerminalScreen,
} from '../../src/components/terminal';

function RegisterNameContent() {
  const router = useRouter();
  const { skipVersion } = useTerminalScreen();
  const [username, setUsername] = useState('');
  const [promptComplete, setPromptComplete] = useState(false);
  const [inputComplete, setInputComplete] = useState(false);
  const [error, setError] = useState('');

  const continueToCredentials = () => {
    const normalizedUsername = username.trim().toLowerCase();
    if (normalizedUsername.length < 3 || normalizedUsername.length > 50) {
      setError('! username must be between 3 and 50 characters');
      return;
    }

    setError('');
    router.push({
      pathname: '/(auth)/register',
      params: { username: normalizedUsername },
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
        <TerminalButton label="back" align="left" onPress={() => router.back()} />
        <TerminalText
          text="system >> input required: name"
          onComplete={() => setPromptComplete(true)}
        />
        {promptComplete ? (
          <TerminalInput
            prefix=">> user.name = "
            value={username}
            onChangeText={(value) => {
              setUsername(value.toLowerCase());
              setError('');
            }}
            onSubmitEditing={continueToCredentials}
            onPrefixComplete={() => setInputComplete(true)}
            typewriterPrefix={skipVersion === 0}
            maxLength={50}
            autoFocus
            returnKeyType="next"
            accessibilityLabel="user name"
          />
        ) : null}
        {error ? (
          <TerminalText text={error} color="red" />
        ) : null}
        <View style={styles.spacer} />
        {inputComplete ? (
          <TerminalButton label="continue" align="right" onPress={continueToCredentials} />
        ) : null}
    </KeyboardAvoidingView>
  );
}

export default function RegisterName() {
  return (
    <TerminalScreen>
      <RegisterNameContent />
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
