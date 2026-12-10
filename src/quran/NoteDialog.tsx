import { X } from 'lucide-react-native'
import { useState } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native'
import { quranMarkColors, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

export type NoteDialogProps = {
  visible: boolean
  surah: number
  verse: number
  surahName: string
  initialNote: string
  /** Present when the note applies to a multi-verse selection. */
  verseCount?: number
  onClose: () => void
  onSave: (text: string) => void | Promise<void>
}

/**
 * Standalone note editor. The caller remounts it with a new `key` for every
 * open so the draft always starts from the current stored note without an
 * effect that would trigger a synchronous state update.
 */
export function NoteDialog({
  visible,
  surah,
  verse,
  surahName,
  initialNote,
  verseCount = 1,
  onClose,
  onSave,
}: NoteDialogProps) {
  const { colors, theme } = useAppTheme()
  const noteColor = quranMarkColors.note[theme]
  const [text, setText] = useState(initialNote)
  const [saving, setSaving] = useState(false)

  if (!visible) return null

  const title = initialNote ? 'تعديل الملاحظة' : 'إضافة ملاحظة'
  const subtitle = verseCount > 1
    ? `سورة ${surahName} · الآية ${verse} · ${verseCount} آيات`
    : `سورة ${surahName} · الآية ${verse}`

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      await onSave(text.trim())
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (saving) return
    setSaving(true)
    try {
      await onSave('')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.5)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
        }}
      >
        <Pressable
          accessibilityLabel="إغلاق نافذة الملاحظة"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          }}
          onPress={onClose}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            backgroundColor: colors.card,
            borderRadius: radius['2xl'],
            borderWidth: 1,
            borderColor: colors.border,
            padding: 20,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 12,
            elevation: 8,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              <Txt size="base" weight="semibold" color={noteColor}>
                {title}
              </Txt>
              <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 2 }}>
                {subtitle}
              </Txt>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="إغلاق"
              style={{
                padding: 4,
                borderRadius: radius.md,
              }}
            >
              <X size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
            editable={!saving}
            placeholder="اكتب ملاحظتك لهذه الآية..."
            placeholderTextColor={colors.mutedForeground}
            style={{
              minHeight: 110,
              maxHeight: 220,
              textAlign: 'right',
              textAlignVertical: 'top',
              writingDirection: 'rtl',
              color: colors.foreground,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: noteColor,
              borderRadius: radius.lg,
              padding: 12,
              fontSize: 14,
              lineHeight: 22,
            }}
          />

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 8,
              marginTop: 18,
            }}
          >
            {initialNote ? (
              <Pressable
                onPress={() => void handleDelete()}
                disabled={saving}
                style={({ pressed }) => ({
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.destructive,
                  opacity: pressed || saving ? 0.75 : 1,
                  marginRight: 'auto',
                })}
              >
                <Txt size="sm" color={colors.destructive}>
                  حذف
                </Txt>
              </Pressable>
            ) : null}

            <Pressable
              onPress={onClose}
              disabled={saving}
              style={({ pressed }) => ({
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.secondary,
                opacity: pressed || saving ? 0.75 : 1,
              })}
            >
              <Txt size="sm" color={colors.foreground}>
                إلغاء
              </Txt>
            </Pressable>

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={({ pressed }) => ({
                paddingHorizontal: 20,
                paddingVertical: 10,
                borderRadius: radius.lg,
                backgroundColor: colors.primary,
                opacity: pressed || saving ? 0.85 : 1,
              })}
            >
              <Txt size="sm" weight="semibold" color={colors.primaryForeground}>
                حفظ
              </Txt>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
