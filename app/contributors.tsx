import { Code, Users } from 'lucide-react-native'
import { View } from 'react-native'

import { AppShell } from '../src/app-shell'
import { radius, useAppTheme } from '../src/theme'
import { Txt } from '../src/ui'

type Contributor = { name: string; role: string; description: string }

const contributors: Contributor[] = [
  { name: 'محمد إسماعيل فيود', role: 'مبرمج', description: 'مطور نسخة الموقع والتطبيق.' },
]

export default function ContributorsScreen() {
  const { colors } = useAppTheme()

  return (
    <AppShell>
      <View style={{ maxWidth: 768, width: '100%', alignSelf: 'center' }}>
        <View
          style={{
            borderRadius: radius['2xl'],
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
            padding: 24,
          }}
        >
          <View style={{ marginBottom: 32, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.muted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Users size={20} color={colors.foreground} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt size="sm" color={colors.mutedForeground}>
                من عملوا على تطوير وبناء موقع وتطبيق رحيق الإسلام.
              </Txt>
            </View>
          </View>

          <View style={{ gap: 16 }}>
            {contributors.map((contributor) => (
              <View
                key={contributor.name}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 16,
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 16,
                }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radius.full,
                    backgroundColor: colors.muted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Code size={20} color={colors.mutedForeground} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Txt size="base" weight="semibold">
                      {contributor.name}
                    </Txt>
                    <View
                      style={{
                        borderRadius: radius.full,
                        backgroundColor: colors.muted,
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                      }}
                    >
                      <Txt size="xs" color={colors.mutedForeground}>
                        {contributor.role}
                      </Txt>
                    </View>
                  </View>
                  <Txt size="sm" lh={24} color={colors.mutedForeground} style={{ marginTop: 4 }}>
                    {contributor.description}
                  </Txt>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </AppShell>
  )
}
