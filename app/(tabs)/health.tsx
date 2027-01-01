import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { Button, Card, Notice, Screen } from "@/components/ui";
import { Text } from "@/components/text";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { findCategory } from "@/lib/vault/schema";
import { checkBreaches } from "@/lib/vault/breach";
import { EXPIRY_WARN_DAYS, OLD_PASSWORD_DAYS, collectPasswords, healthReport } from "@/lib/vault/vault";

export default function HealthScreen() {
  const { vault } = useSession();
  const custom = vault.customCategories;
  const report = useMemo(() => healthReport(vault.items, custom), [vault.items, custom]);
  const title = (id: string) => vault.items.find((i) => i.id === id)?.title ?? "—";
  const catOf = (id: string) => { const it = vault.items.find((i) => i.id === id); return it ? findCategory(it.category, custom).label : ""; };
  const [breach, setBreach] = useState<{ id: string; count: number }[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [breachError, setBreachError] = useState("");
  const runBreach = async () => {
    setChecking(true);
    setBreachError("");
    try {
      const all = collectPasswords(vault.items, custom);
      const counts = await checkBreaches(all.map((x) => x.pw));
      setBreach(all.flatMap((x) => ((counts.get(x.pw) ?? 0) > 0 ? [{ id: x.id, count: counts.get(x.pw)! }] : [])));
    } catch {
      setBreachError("اتصال به سرویس بررسی نشت برقرار نشد. اینترنت (و در صورت نیاز فیلترشکن) را بررسی کنید.");
    } finally {
      setChecking(false);
    }
  };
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
      <Card>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Ionicons name="globe" size={20} color={breach && breach.length ? colors.danger : colors.teal} />
          <Text style={{ color: colors.text, fontWeight: "700", flex: 1, textAlign: "right" }}>بررسی نشت رمز (نیازمند اینترنت)</Text>
        </View>
        {breach ? (breach.length === 0 ? <Text style={{ color: colors.ok, textAlign: "right", marginBottom: 8 }}>هیچ‌کدام از رمزها در نشت‌های شناخته‌شده دیده نشد.</Text> : breach.map((b) => (
          <Text key={b.id} style={{ color: colors.danger, textAlign: "right", marginBottom: 4 }}>• {title(b.id)}: در نشت‌ها {b.count.toLocaleString("fa-IR")} بار دیده شده؛ رمز را عوض کنید.</Text>
        ))) : null}
        {breachError ? <Text style={{ color: colors.danger, textAlign: "right", marginBottom: 8 }}>{breachError}</Text> : null}
        <Button kind="ghost" icon="search" label={checking ? "در حال بررسی…" : "بررسی رمزها"} disabled={checking || report.total === 0} onPress={() => void runBreach()} />
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 8, lineHeight: 20 }}>فقط ۵ نویسهٔ اول اثر انگشت (هش) هر رمز به سرویس Have I Been Pwned فرستاده می‌شود، نه خود رمز. این کار فقط وقتی دکمه را بزنید انجام می‌شود.</Text>
      </Card>
      <Notice tone="info" text="بقیهٔ بررسی‌ها فقط روی همین گوشی انجام می‌شود و هیچ رمزی به اینترنت فرستاده نمی‌شود." />
    </Screen>
  );
}
