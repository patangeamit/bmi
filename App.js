import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

/* ============ Utils ============ */
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const toNum = (s) => {
  if (typeof s !== "string") return 0;
  const n = parseFloat(s.replace(/[^0-9.]/g, ""));
  return isNaN(n) ? 0 : n;
};
const fmt1 = (n) => (isFinite(n) ? n.toFixed(1) : "—");
const cmToM = (cm) => cm / 100;
const mToCm = (m) => m * 100;
const inToM = (inch) => inch * 0.0254;
const ftInToM = (ft, inch) => inToM(ft * 12 + inch);
const mToFtIn = (m) => {
  const totalIn = m / 0.0254;
  const ft = Math.floor(totalIn / 12);
  const inch = Math.round(totalIn - ft * 12);
  return { ft, inch: clamp(inch, 0, 11) };
};
const kgToLb = (kg) => kg * 2.2046226218;
const lbToKg = (lb) => lb / 2.2046226218;

/* ============ Small UI ============ */
function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segmentWrap}>
      {options.map((opt) => {
        const active = opt === value;
        return (
          <TouchableOpacity
            key={opt}
            style={[styles.segment, active && styles.segmentActive]}
            onPress={() => onChange(opt)}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{opt}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function RowKV({ k, v, highlight }) {
  return (
    <View style={styles.kvRow}>
      <Text style={styles.kvKey}>{k}</Text>
      <Text style={[styles.kvVal, highlight && styles.kvValHighlight]}>{v}</Text>
    </View>
  );
}

function Gauge({ bmi }) {
  const min = 10, max = 40;
  const pct = Math.max(0, Math.min(1, (bmi - min) / (max - min)));
  const color = bmi <= 0 ? "#1a2330" : bmi < 18.5 ? "#5ec5ff" : bmi < 25 ? "#4CD964" : bmi < 30 ? "#ffd56b" : "#ff6b6b";
  const label =
    bmi <= 0 ? "—" : bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal" : bmi < 30 ? "Overweight" : "Obesity";

  return (
    <View>
      <View style={styles.gaugeTrack}>
        <View style={[styles.gaugeFill, { flex: Math.max(0.001, pct), backgroundColor: color }]} />
        <View style={{ flex: Math.max(0.001, 1 - pct) }} />
      </View>
      <View style={styles.gaugeLegendRow}>
        <Legend label="Under" color="#5ec5ff" />
        <Legend label="Normal" color="#4CD964" />
        <Legend label="Over" color="#ffd56b" />
        <Legend label="Obesity" color="#ff6b6b" />
      </View>
      {/* <Text style={[styles.gaugeLabel, { color }]}>{label}</Text> */}
    </View>
  );
}
function Legend({ label, color }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

/* ============ Screen ============ */
function AppScreen() {
  /* Independent units */
  const [heightUnit, setHeightUnit] = useState("cm");      // "cm" | "m" | "ft+in"
  const [weightUnit, setWeightUnit] = useState("kg");      // "kg" | "lb"

  /* Height inputs */
  const [hCm, setHCm] = useState("170");
  const [hM, setHM] = useState("1.70");
  const [hFt, setHFt] = useState("5");
  const [hIn, setHIn] = useState("7");

  /* Weight inputs */
  const [wKg, setWKg] = useState("65");
  const [wLb, setWLb] = useState("143");

  const reset = () => {
    setHeightUnit("cm");
    setWeightUnit("kg");
    setHCm("170"); setHM("1.70"); setHFt("5"); setHIn("7");
    setWKg("65"); setWLb("143");
  };

  /* ---- Canonicalize to meters & kilograms for computation ---- */
  const heightM = useMemo(() => {
    if (heightUnit === "cm") {
      const v = toNum(hCm);
      return v > 0 ? cmToM(v) : 0;
    }
    if (heightUnit === "m") {
      const v = toNum(hM);
      return v > 0 ? v : 0;
    }
    // ft+in
    const ft = toNum(hFt);
    const inch = toNum(hIn);
    return ft > 0 || inch > 0 ? ftInToM(ft, clamp(inch, 0, 11)) : 0;
  }, [heightUnit, hCm, hM, hFt, hIn]);

  const weightKg = useMemo(() => {
    if (weightUnit === "kg") {
      const v = toNum(wKg);
      return v > 0 ? v : 0;
    }
    const v = toNum(wLb);
    return v > 0 ? lbToKg(v) : 0;
  }, [weightUnit, wKg, wLb]);

  /* BMI */
  const bmi = useMemo(() => {
    if (heightM <= 0 || weightKg <= 0) return 0;
    return weightKg / (heightM * heightM);
  }, [heightM, weightKg]);

  /* Healthy range for this height (BMI 18.5–24.9) */
  const healthyRangeText = useMemo(() => {
    if (heightM <= 0) return "—";
    const minKg = 18.5 * heightM * heightM;
    const maxKg = 24.9 * heightM * heightM;

    if (weightUnit === "kg") {
      return `Ideal range: ${fmt1(minKg)}–${fmt1(maxKg)} kg`;
    } else {
      return `Ideal range: ${fmt1(kgToLb(minKg))}–${fmt1(kgToLb(maxKg))} lb`;
    }
  }, [heightM, weightUnit]);

  const category =
    bmi <= 0 ? "—" : bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal" : bmi < 30 ? "Overweight" : "Obesity";

  /* ---- Unit change helpers: keep values sensible but do not auto-convert user text ----
     We keep canonical meters/kg for math. When user switches a unit, we *derive*
     a reasonable display value from the canonical figure if available, else keep defaults.
  ------------------------------------------------------------------------------- */
  const applyHeightUnit = (unit) => {
    // compute from current canonical heightM where possible
    if (heightM > 0) {
      if (unit === "cm") setHCm(String(Math.round(mToCm(heightM))));
      if (unit === "m") setHM(heightM.toFixed(2));
      if (unit === "ft+in") {
        const { ft, inch } = mToFtIn(heightM);
        setHFt(String(ft));
        setHIn(String(inch));
      }
    }
    setHeightUnit(unit);
  };

  const applyWeightUnit = (unit) => {
    if (weightKg > 0) {
      if (unit === "kg") setWKg(String(Math.round(weightKg)));
      if (unit === "lb") setWLb(String(Math.round(kgToLb(weightKg))));
    }
    setWeightUnit(unit);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>BMI Calculator</Text>
        <Text style={styles.headerSubtitle}>Independent unit switching</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={{ flex: 1, backgroundColor: "#0e1116" }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Height */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Height</Text>
            <Segmented options={["cm", "m", "ft+in"]} value={heightUnit} onChange={applyHeightUnit} />

            {heightUnit === "cm" && (
              <>
                <Text style={styles.label}>Value</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={hCm}
                    onChangeText={setHCm}
                    keyboardType="numeric"
                    placeholder="e.g., 170"
                    placeholderTextColor="#8d98a7"
                    style={styles.input}
                  />
                  <Text style={styles.unitTag}>cm</Text>
                </View>
              </>
            )}

            {heightUnit === "m" && (
              <>
                <Text style={styles.label}>Value</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={hM}
                    onChangeText={setHM}
                    keyboardType="numeric"
                    placeholder="e.g., 1.70"
                    placeholderTextColor="#8d98a7"
                    style={styles.input}
                  />
                  <Text style={styles.unitTag}>m</Text>
                </View>
              </>
            )}

            {heightUnit === "ft+in" && (
              <>
                <Text style={styles.label}>Value</Text>
                <View style={[styles.rowSplit, { gap: 8 }]}>
                  <View style={[styles.inputRow, { flex: 1 }]}>
                    <TextInput
                      value={hFt}
                      onChangeText={(t) => setHFt(t.replace(/[^0-9]/g, ""))}
                      keyboardType="number-pad"
                      placeholder="ft"
                      placeholderTextColor="#8d98a7"
                      style={styles.input}
                    />
                    <Text style={styles.unitTag}>ft</Text>
                  </View>
                  <View style={[styles.inputRow, { flex: 1 }]}>
                    <TextInput
                      value={hIn}
                      onChangeText={(t) => {
                        const v = parseInt((t || "0").replace(/[^0-9]/g, ""), 10);
                        setHIn(String(clamp(isNaN(v) ? 0 : v, 0, 11)));
                      }}
                      keyboardType="number-pad"
                      placeholder="in"
                      placeholderTextColor="#8d98a7"
                      style={styles.input}
                    />
                    <Text style={styles.unitTag}>in</Text>
                  </View>
                </View>
              </>
            )}
          </View>

          {/* Weight */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Weight</Text>
            <Segmented options={["kg", "lb"]} value={weightUnit} onChange={applyWeightUnit} />

            {weightUnit === "kg" && (
              <>
                <Text style={styles.label}>Value</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={wKg}
                    onChangeText={setWKg}
                    keyboardType="numeric"
                    placeholder="e.g., 65"
                    placeholderTextColor="#8d98a7"
                    style={styles.input}
                  />
                  <Text style={styles.unitTag}>kg</Text>
                </View>
              </>
            )}

            {weightUnit === "lb" && (
              <>
                <Text style={styles.label}>Value</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={wLb}
                    onChangeText={setWLb}
                    keyboardType="numeric"
                    placeholder="e.g., 143"
                    placeholderTextColor="#8d98a7"
                    style={styles.input}
                  />
                  <Text style={styles.unitTag}>lb</Text>
                </View>
              </>
            )}
          </View>

          {/* Results */}
          <View style={[styles.card, { paddingTop: 16 }]}>
            <Text style={styles.cardTitle}>Results</Text>
            <RowKV k="BMI" v={fmt1(bmi)} highlight />
            <RowKV k="Category" v={category} />
            <Gauge bmi={bmi} />
            <Text style={[styles.idealText, { marginTop: 10 }]}>{healthyRangeText}</Text>
            <Text style={styles.subtle}>
              BMI is a screening tool and may not perfectly reflect body fat or health for every individual.
              Consult a healthcare professional for personalised advice.
            </Text>
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ============ Root ============ */
export default function App() {
  return (
    <SafeAreaProvider>
      <AppScreen />
    </SafeAreaProvider>
  );
}

/* ============ Styles (premium glass) ============ */
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#0e1116" },

  header: {
    paddingTop: 20,
    paddingBottom: 22,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    backgroundColor: "#15202b",
    borderBottomWidth: 1,
    borderColor: "#223041",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  headerTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 0.3,
    textAlign: "center",
  },
  headerSubtitle: {
    color: "#c8d5e1",
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
  },

  content: { padding: 16, gap: 12 },

  card: {
    backgroundColor: "#121720",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#1a2230",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  cardTitle: {
    color: "#e8f2ff",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 10,
  },

  segmentWrap: {
    flexDirection: "row",
    backgroundColor: "#131922",
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: "#1d2430",
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  segmentActive: {
    backgroundColor: "#1e2633",
    borderWidth: 1,
    borderColor: "#2c3547",
  },
  segmentText: {
    color: "#9fb0c0",
    fontWeight: "600",
  },
  segmentTextActive: {
    color: "#eaf2ff",
    fontWeight: "800",
  },

  label: { color: "#a9b6c6", marginTop: 8 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0f141d",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#202a39",
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
  },
  rowSplit: { flexDirection: "row" },
  input: { flex: 1, color: "#eaf2ff", fontSize: 18, paddingVertical: 4 },
  unitTag: { color: "#93a4b6", marginLeft: 8 },

  actionsRow: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  primaryBtn: {
    backgroundColor: "#1e2633",
    borderColor: "#2c3547",
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  primaryBtnText: { color: "#d9ecff", fontWeight: "800", letterSpacing: 0.3 },

  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  kvKey: { color: "#aab6c7", fontSize: 14 },
  kvVal: { color: "#e8f2ff", fontSize: 16, fontWeight: "700" },
  kvValHighlight: { color: "#4CD964", fontSize: 18, fontWeight: "900" },

  // Gauge
  gaugeTrack: {
    marginTop: 10,
    flexDirection: "row",
    height: 12,
    backgroundColor: "#0f141d",
    borderRadius: 999,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#202a39",
  },
  gaugeFill: { height: "100%" },
  gaugeLegendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 6 },
  legendText: { color: "#93a4b6", fontSize: 12 },
  gaugeLabel: {
    marginTop: 6,
    fontWeight: "900",
    letterSpacing: 0.3,
    alignSelf: "left",
  },

  idealText: { color: "#cfe6ff", fontWeight: "700" },
  subtle: { color: "#8893a1", fontSize: 12, marginTop: 10 },
});



          // {/* Actions */}
          // <View style={styles.card}>
          //   <Text style={styles.cardTitle}>Actions</Text>
          //   <View style={styles.actionsRow}>
          //     <TouchableOpacity style={styles.primaryBtn} onPress={reset}>
          //       <Text style={styles.primaryBtnText}>Reset</Text>
          //     </TouchableOpacity>
          //   </View>
          // </View>
