import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { authApi, plantsApi, profileApi, settingsApi } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { usePlant } from '../../src/context/PlantContext';
import type { PlantStatus, Profile, Settings } from '../../src/types';
import { terminal } from '../../src/theme';
import {
  TerminalButton,
  TerminalInput,
  TerminalMenuList,
  TerminalScreen,
  TerminalText,
  useTerminalScreen,
} from '../../src/components/terminal';

type EditKey = 'threshold' | 'burstMs' | 'soakMs' | 'maxBursts' | 'autoMode' | 'notificationsEnabled' | 'username' | 'email' | 'password';
type SaveGroup = 'watering' | 'notifications' | 'account' | 'password';
type FormState = {
  threshold: string;
  burstMs: string;
  soakMs: string;
  maxBursts: string;
  autoMode: boolean;
  notificationsEnabled: boolean;
  username: string;
  email: string;
  currentPassword: string;
  newPassword: string;
};
type Row = { id: string; text: string; editKey?: EditKey; heading?: boolean; groupIndex?: number; lastInGroup?: boolean };

const emptyForm: FormState = {
  threshold: '',
  burstMs: '',
  soakMs: '',
  maxBursts: '',
  autoMode: false,
  notificationsEnabled: true,
  username: '',
  email: '',
  currentPassword: '',
  newPassword: '',
};

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'settings unavailable';
}

function groupFor(key: EditKey): SaveGroup {
  if (['threshold', 'burstMs', 'soakMs', 'maxBursts', 'autoMode'].includes(key)) return 'watering';
  if (key === 'notificationsEnabled') return 'notifications';
  if (key === 'password') return 'password';
  return 'account';
}

function SettingRow({
  row,
  typed,
  disabled,
  onTyped,
  onEdit,
}: {
  row: Row;
  typed: boolean;
  disabled: boolean;
  onTyped: () => void;
  onEdit: (key: EditKey) => void;
}) {
  const text = (
    <TerminalText
      text={row.text}
      lowercase={!row.heading}
      typewrite={!typed}
      onComplete={onTyped}
    />
  );
  if (!row.editKey) return <View style={styles.settingRow}>{text}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`edit ${row.text}`}
      disabled={disabled}
      hitSlop={4}
      onPress={() => onEdit(row.editKey!)}
      style={({ pressed }) => [styles.settingRow, pressed && !disabled ? styles.pressed : null]}
    >
      {text}
    </Pressable>
  );
}

function PasswordEditor({
  form,
  setForm,
  onReady,
  saving,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onReady: () => void;
  saving: boolean;
}) {
  const { skipVersion } = useTerminalScreen();
  const [currentComplete, setCurrentComplete] = useState(false);
  return (
    <View>
      <TerminalInput
        prefix=">> current password = "
        value={form.currentPassword}
        onChangeText={(value) => setForm((current) => ({ ...current, currentPassword: value }))}
        typewriterPrefix={skipVersion === 0}
        onPrefixComplete={() => setCurrentComplete(true)}
        secureTextEntry
        autoComplete="current-password"
        editable={!saving}
        autoFocus
      />
      {currentComplete ? (
        <TerminalInput
          prefix=">> new password = "
          value={form.newPassword}
          onChangeText={(value) => setForm((current) => ({ ...current, newPassword: value }))}
          typewriterPrefix={skipVersion === 0}
          onPrefixComplete={onReady}
          secureTextEntry
          autoComplete="new-password"
          editable={!saving}
        />
      ) : null}
    </View>
  );
}

function AccountEditor({
  field,
  form,
  setForm,
  onReady,
  saving,
}: {
  field: 'username' | 'email';
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onReady: () => void;
  saving: boolean;
}) {
  const { skipVersion } = useTerminalScreen();
  const [valueComplete, setValueComplete] = useState(false);
  return (
    <View>
      <TerminalInput
        prefix={field === 'username' ? '>> user.name = ' : '>> user.email = '}
        value={form[field]}
        onChangeText={(value) => setForm((current) => ({ ...current, [field]: value.toLowerCase() }))}
        typewriterPrefix={skipVersion === 0}
        onPrefixComplete={() => setValueComplete(true)}
        keyboardType={field === 'email' ? 'email-address' : 'default'}
        autoComplete={field === 'email' ? 'email' : 'username'}
        autoCapitalize="none"
        editable={!saving}
        autoFocus
      />
      {valueComplete ? (
        <TerminalInput
          prefix=">> current password = "
          value={form.currentPassword}
          onChangeText={(value) => setForm((current) => ({ ...current, currentPassword: value }))}
          typewriterPrefix={skipVersion === 0}
          onPrefixComplete={onReady}
          secureTextEntry
          autoComplete="current-password"
          editable={!saving}
        />
      ) : null}
    </View>
  );
}

function InlineInput(props: React.ComponentProps<typeof TerminalInput>) {
  const { skipVersion } = useTerminalScreen();
  return <TerminalInput {...props} typewriterPrefix={skipVersion === 0} />;
}

export default function SettingsScreen() {
  const router = useRouter();
  const { logout, updateUser } = useAuth();
  const { selectedPlant, updatePlant, clearPlant } = usePlant();
  const [status, setStatus] = useState<PlantStatus | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [errorComplete, setErrorComplete] = useState(false);
  const [success, setSuccess] = useState('');
  const [headerComplete, setHeaderComplete] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [editing, setEditing] = useState<EditKey | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [logoutPromptComplete, setLogoutPromptComplete] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const editingRef = useRef<EditKey | null>(null);
  const settingsRequestRef = useRef(0);
  const focusedRef = useRef(false);
  const currentPlantIdRef = useRef(selectedPlant?.id);
  currentPlantIdRef.current = selectedPlant?.id;
  const plantId = selectedPlant?.id;

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  const load = useCallback(async (showLoading = false) => {
    if (!plantId) return;
    const requestId = ++settingsRequestRef.current;
    if (showLoading) setLoading(true);
    setError('');
    setErrorComplete(false);
    try {
      const [nextStatus, nextSettings, nextProfile] = await Promise.all([
        plantsApi.status(plantId),
        settingsApi.get(),
        profileApi.get(),
      ]);
      if (requestId !== settingsRequestRef.current) return;
      setStatus(nextStatus);
      setSettings(nextSettings.settings);
      setProfile(nextProfile.profile);
      updatePlant(nextStatus.plant);
      if (editingRef.current === null) {
        setForm((current) => ({
          ...current,
          threshold: String(nextStatus.plant.threshold),
          burstMs: String(nextStatus.plant.burstMs),
          soakMs: String(nextStatus.plant.soakMs),
          maxBursts: String(nextStatus.plant.maxBursts),
          autoMode: nextStatus.plant.autoMode,
          notificationsEnabled: nextSettings.settings.notificationsEnabled,
          username: nextProfile.profile.username,
          email: nextProfile.profile.email,
        }));
      }
    } catch (caught) {
      if (requestId === settingsRequestRef.current) setError(messageFrom(caught));
    } finally {
      if (requestId === settingsRequestRef.current) setLoading(false);
    }
  }, [plantId, updatePlant]);

  useEffect(() => {
    settingsRequestRef.current += 1;
    setStatus(null);
    setSettings(null);
    setProfile(null);
    setForm(emptyForm);
    setLoading(true);
    setEditing(null);
    editingRef.current = null;
    setEditorReady(false);
    setVisibleCount(0);
    setError('');
    setErrorComplete(false);
    setSuccess('');
    setLogoutConfirm(false);
  }, [plantId]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    void load();
    return () => {
      focusedRef.current = false;
      settingsRequestRef.current += 1;
    };
  }, [load]));

  const groups = useMemo<{ id: string; heading: string; rows: Row[] }[]>(() => [
    {
      id: 'watering',
      heading: 'WATERING',
      rows: [
        { id: 'threshold', text: `threshold = ${form.threshold} %`, editKey: 'threshold' },
        { id: 'burst', text: `burst = ${form.burstMs} ms`, editKey: 'burstMs' },
        { id: 'soak', text: `soak = ${form.soakMs} ms`, editKey: 'soakMs' },
        { id: 'max-bursts', text: `max bursts = ${form.maxBursts}`, editKey: 'maxBursts' },
      ],
    },
    {
      id: 'mode',
      heading: 'MODE',
      rows: [
        { id: 'mode', text: `mode = ${form.autoMode ? 'auto' : 'manual'}`, editKey: 'autoMode' },
      ],
    },
    {
      id: 'notifications',
      heading: 'NOTIFICATIONS',
      rows: [
        { id: 'warning-notifications', text: `warning notifications = ${form.notificationsEnabled ? 'on' : 'off'}`, editKey: 'notificationsEnabled' },
      ],
    },
    {
      id: 'account',
      heading: 'ACCOUNT',
      rows: [
        { id: 'username', text: `user.name = ${form.username}`, editKey: 'username' },
        { id: 'email', text: `user.email = ${form.email}`, editKey: 'email' },
        { id: 'password', text: 'user.password = hidden', editKey: 'password' },
      ],
    },
  ], [form]);

  const rows = useMemo<Row[]>(() => groups.flatMap((group, groupIndex) => [
    { id: `${group.id}-heading`, text: group.heading, heading: true, groupIndex },
    ...group.rows.map((row, index) => ({
      ...row,
      groupIndex,
      lastInGroup: index === group.rows.length - 1,
    })),
  ]), [groups]);

  const dataReady = Boolean(status && settings && profile && status.plant.id === plantId);
  const allTyped = dataReady && visibleCount >= rows.length - 1;

  const beginEdit = (key: EditKey) => {
    if (!allTyped || logoutConfirm) return;
    setEditing(key);
    editingRef.current = key;
    setForm((current) => ({ ...current, currentPassword: '', newPassword: '' }));
    setEditorReady(key === 'autoMode' || key === 'notificationsEnabled');
    setError('');
    setSuccess('');
    setLogoutConfirm(false);
  };

  const updateTextField = (key: keyof FormState, value: string) => {
    setForm((current) => ({
      ...current,
      [key]: key === 'username' || key === 'email' ? value.toLowerCase() : value,
    }));
    setError('');
    setSuccess('');
  };

  const validateWatering = () => {
    if ([form.threshold, form.burstMs, form.soakMs, form.maxBursts].some((value) => value.trim().length === 0)) {
      throw new Error('Watering values are required');
    }
    const threshold = Number(form.threshold);
    const burstMs = Number(form.burstMs);
    const soakMs = Number(form.soakMs);
    const maxBursts = Number(form.maxBursts);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) throw new Error('threshold must be a number between 0 and 100');
    if (!Number.isSafeInteger(burstMs) || burstMs < 500 || burstMs > 10000) throw new Error('burstMs must be an integer between 500 and 10000');
    if (!Number.isSafeInteger(soakMs) || soakMs < 0 || soakMs > 600000) throw new Error('soakMs must be an integer between 0 and 600000');
    if (!Number.isSafeInteger(maxBursts) || maxBursts < 1 || maxBursts > 50) throw new Error('maxBursts must be an integer between 1 and 50');
    return { threshold, burstMs, soakMs, maxBursts };
  };

  const save = async () => {
    if (!editing || !plantId) return;
    const savingPlantId = plantId;
    const group = groupFor(editing);
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      if (group === 'watering') {
        const values = validateWatering();
        const response = await plantsApi.update(savingPlantId, { ...values, autoMode: form.autoMode });
        if (!focusedRef.current || currentPlantIdRef.current !== savingPlantId) return;
        updatePlant(response.plant);
        setStatus((current) => current ? { ...current, plant: response.plant } : current);
        setForm((current) => ({
          ...current,
          threshold: String(response.plant.threshold),
          burstMs: String(response.plant.burstMs),
          soakMs: String(response.plant.soakMs),
          maxBursts: String(response.plant.maxBursts),
          autoMode: response.plant.autoMode,
        }));
      } else if (group === 'notifications') {
        const response = await settingsApi.update({ notificationsEnabled: form.notificationsEnabled });
        setSettings(response.settings);
        setForm((current) => ({ ...current, notificationsEnabled: response.settings.notificationsEnabled }));
      } else if (group === 'account') {
        const username = form.username.trim().toLowerCase();
        const email = form.email.trim().toLowerCase();
        if (username.length < 3 || username.length > 50) throw new Error('Username must be between 3 and 50 characters');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid email address is required');
        if (!form.currentPassword) throw new Error('Current password is required to change username or email');
        const response = await profileApi.update({ username, email, currentPassword: form.currentPassword });
        setProfile(response.profile);
        updateUser({ username: response.profile.username, email: response.profile.email });
        setForm((current) => ({ ...current, username: response.profile.username, email: response.profile.email, currentPassword: '' }));
      } else {
        if (!form.currentPassword || !form.newPassword) throw new Error('Current password and new password are required');
        if (form.newPassword.length < 8) throw new Error('New password must be at least 8 characters long');
        if (form.newPassword === form.currentPassword) throw new Error('New password must be different from the current password');
        const response = await authApi.changePassword(form.currentPassword, form.newPassword);
        updateUser(response.user);
        setForm((current) => ({ ...current, currentPassword: '', newPassword: '' }));
      }
      setSuccess('system >> saved');
      setEditing(null);
      editingRef.current = null;
      setEditorReady(false);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    setError('');
    try {
      await logout();
      clearPlant();
      router.replace('/');
    } catch (caught) {
      setError(messageFrom(caught));
      setLoggingOut(false);
    }
  };

  const renderEditor = (key: EditKey) => {
    if (key === 'password') {
      return <PasswordEditor form={form} setForm={setForm} onReady={() => setEditorReady(true)} saving={saving} />;
    }
    if (key === 'username' || key === 'email') {
      return <AccountEditor field={key} form={form} setForm={setForm} onReady={() => setEditorReady(true)} saving={saving} />;
    }
    if (key === 'autoMode') {
      return (
        <TerminalMenuList
          items={[{ id: 'auto', label: 'auto', disabled: saving }, { id: 'manual', label: 'manual', disabled: saving }]}
          selectedId={form.autoMode ? 'auto' : 'manual'}
          onChange={(id) => setForm((current) => ({ ...current, autoMode: id === 'auto' }))}
          onSelect={() => {}}
        />
      );
    }
    if (key === 'notificationsEnabled') {
      return (
        <Pressable disabled={saving} hitSlop={4} onPress={() => setForm((current) => ({ ...current, notificationsEnabled: !current.notificationsEnabled }))} style={styles.settingRow}>
          <Text style={styles.toggleText}>WARNING NOTIFICATIONS [{form.notificationsEnabled ? 'ON' : 'OFF'}]</Text>
        </Pressable>
      );
    }

    const config: Record<'threshold' | 'burstMs' | 'soakMs' | 'maxBursts', { prefix: string; field: keyof FormState; numeric?: boolean }> = {
      threshold: { prefix: '>> threshold = ', field: 'threshold', numeric: true },
      burstMs: { prefix: '>> burst = ', field: 'burstMs', numeric: true },
      soakMs: { prefix: '>> soak = ', field: 'soakMs', numeric: true },
      maxBursts: { prefix: '>> max bursts = ', field: 'maxBursts', numeric: true },
    };
    const current = config[key];
    return (
      <InlineInput
        prefix={current.prefix}
        value={String(form[current.field])}
        onChangeText={(value) => updateTextField(current.field, value)}
        onPrefixComplete={() => setEditorReady(true)}
        keyboardType={current.numeric ? 'decimal-pad' : 'default'}
        autoCapitalize="none"
        editable={!saving}
        autoFocus
      />
    );
  };

  if (!selectedPlant) return <Redirect href={'/pair' as any} />;

  return (
    <TerminalScreen contentStyle={styles.screenContent}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <ScrollView style={styles.page} contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
          <TerminalButton label="menu" align="left" onPress={() => router.push({ pathname: '/menu', params: { from: 'settings' } } as any)} />
          <TerminalText text="system >> settings" onComplete={() => setHeaderComplete(true)} />
          {headerComplete && loading && !dataReady ? <TerminalText text="system >> loading settings" waiting /> : null}
          {error ? <TerminalText text={`! ${error}`} color="red" onComplete={() => setErrorComplete(true)} /> : null}
          {success ? <TerminalText text={success} /> : null}
          {headerComplete && dataReady ? (
            <>
              {rows.slice(0, visibleCount + 1).map((row, index) => (
                <View
                  key={row.id}
                  style={[
                    row.heading ? styles.sectionHeading : null,
                    !row.heading && !row.lastInGroup ? styles.groupItemSpacing : null,
                  ]}
                >
                  {editing && row.editKey === editing ? renderEditor(editing) : (
                    <SettingRow
                      row={row}
                      typed={index < visibleCount || allTyped}
                      disabled={!allTyped || saving || loggingOut}
                      onTyped={() => {
                        if (index === visibleCount) setVisibleCount((count) => Math.min(count + 1, rows.length - 1));
                      }}
                      onEdit={beginEdit}
                    />
                  )}
                </View>
              ))}
              {allTyped && !logoutConfirm ? (
                <View style={[styles.logoutArea, styles.bottomActions]}>
                  <View>
                    {editing && editorReady ? (
                      <TerminalButton label="save" align="center" loading={saving} onPress={save} />
                    ) : null}
                  </View>
                  <TerminalButton
                    label="log out"
                    align="right"
                    onPress={() => {
                      setEditing(null);
                      editingRef.current = null;
                      setLogoutConfirm(true);
                      setLogoutPromptComplete(false);
                      setSuccess('');
                      setError('');
                    }}
                  />
                </View>
              ) : null}
              {logoutConfirm ? (
                <View style={styles.logoutArea}>
                  <TerminalText text="system >> confirm log out?" onComplete={() => setLogoutPromptComplete(true)} />
                  {logoutPromptComplete ? (
                    <View style={styles.confirmActions}>
                      <TerminalButton label="cancel" align="center" disabled={loggingOut} onPress={() => setLogoutConfirm(false)} />
                      <TerminalButton label="confirm" align="center" loading={loggingOut} onPress={confirmLogout} />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
          {headerComplete && errorComplete && !loading && !dataReady && error ? (
            <TerminalButton label="retry" align="right" onPress={() => void load(true)} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  screenContent: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  page: {
    flex: 1,
  },
  pageContent: {
    paddingHorizontal: terminal.padding.horizontal,
    paddingTop: terminal.padding.vertical,
    paddingBottom: terminal.padding.vertical,
  },
  settingRow: {
    minHeight: 36,
    justifyContent: 'center',
  },
  sectionHeading: {
    marginTop: 28,
    marginBottom: 6,
  },
  groupItemSpacing: {
    marginBottom: 5,
  },
  pressed: {
    opacity: terminal.unselectedOpacity,
  },
  toggleText: {
    color: terminal.colors.blue,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  logoutArea: {
    marginTop: 72,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
