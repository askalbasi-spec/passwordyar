import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { View } from "react-native";

import { Card, Notice, Screen } from "@/components/ui";
import { Text } from "@/components/text";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { findCategory } from "@/lib/vault/schema";
import { EXPIRY_WARN_DAYS, OLD_PASSWORD_DAYS, healthReport } from "@/lib/vault/vault";

export default function HealthScreen() {
  const { vault } = useSession();
  const custom = vault.customCategories;
  const report = useMemo(() => healthReport(vault.items, custom), [vault.items, custom]);
  const title = (id: string) => vault.items.find((i) => i.id === id)?.title ?? "—";
  const catOf = (id: string) => { const it = vault.items.find((i) => i.id === id); return it ? findCategory(it.category, custom).label : ""; };
  const tone = report.score >= 80 ? colors.ok : report.score >= 50 ? colors.gold : colors.danger;

  const Section = ({ icon, label, ids }: { icon: keyof typeof Ionicons.glyphMap; label: string; ids: string[] }) => (
    <Card>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
        <Ionicons name={icon} size={20} color={ids.length ? colors.gold : colors.ok} />
        <Text style={{ color: colors.text, fontWeight: "700", flex: 1, textAlign: "right" }}>{label}</Text>
        <Text style={{ color: ids.length ? colors.gold : colors.ok, fontWeight: "700" }}>{ids.length}</Text>
      </View>
      {ids.map((id) => <Text key={id} style={{ color: colors.muted, textAlign: "right", marginTop: 6 }}>• {title(id)} ({catOf(id)})</Text>)}
    </Card>
  );

  return (
    <Screen title="مرکز سلامت رمزها">
      <Card>
        <Text style={{ color: tone, fontSize: 40, fontWeight: "700", textAlign: "center" }}>{report.score}٪</Text>
        <Text style={{ color: colors.muted, textAlign: "center" }}>{report.total === 0 ? "هنوز رمزی ذخیره نکرده‌اید." : `از ${report.total} رمز ذخیره‌شده`}</Text>
      </Card>
      <Section icon="alert-circle" label="رمزهای ضعیف" ids={report.weak} />
      <Section icon="copy" label="رمزهای تکراری" ids={report.reused.flat()} />
      <Section icon="time" label={`رمزهای قدیمی (بیش از ${OLD_PASSWORD_DAYS} روز بدون تغییر)`} ids={report.old} />
      <Card>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
          <Ionicons name="calendar" size={20} color={report.expiring.length ? colors.gold : colors.ok} />
          <Text style={{ color: colors.text, fontWeight: "700", flex: 1, textAlign: "right" }}>انقضا و تمدید (تا {EXPIRY_WARN_DAYS} روز آینده)</Text>
          <Text style={{ color: report.expiring.length ? colors.gold : colors.ok, fontWeight: "700" }}>{report.expiring.length}</Text>
        </View>
        {report.expiring.map((e, i) => (
          <Text key={`${e.id}-${i}`} style={{ color: e.days < 0 ? colors.danger : colors.muted, textAlign: "right", marginTop: 6 }}>
            • {title(e.id)} — {e.field}: {e.days < 0 ? `${-e.days} روز از انقضا گذشته` : e.days === 0 ? "امروز" : `${e.days} روز دیگر`}
          </Text>
        ))}
      </Card>
      <Notice tone="info" text="این بررسی فقط روی همین گوشی انجام می‌شود و هیچ رمزی به اینترنت فرستاده نمی‌شود. بررسی نشت رمز از طریق اینترنت هنوز در برنامه نیست." />
    </Screen>
  );
}
