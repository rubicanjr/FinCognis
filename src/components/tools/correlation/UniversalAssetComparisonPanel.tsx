"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import {
  AnalyzeResponseSchema,
  AssetsApiResponseSchema,
  DiscoverResponseSchema,
  type AnalyzeRequest,
  type AnalyzeResponse,
  type AssetsApiResponse,
  type DiscoverResponse,
} from "@/lib/contracts/universal-asset-schemas";
import {
  AssetClass,
  type NormalizedAsset,
  type UniversalMetrics,
} from "@/components/tools/correlation/universal-asset-comparison";
import AssetSearchInput from "@/components/AssetSearchInput";
import type { CatalogAssetClass } from "@/data/asset-catalog";
import type { AssetSelectionPayload } from "@/hooks/useAssetSearch";
import {
  resolveAnalysisCriteria,
  type AnalysisCriterion,
  type StockMarketType,
} from "@/lib/analysis/analysis-criteria";
import { resolveCriterionDisplayScore } from "@/lib/analysis/criteria-display-score";
import { computeCriteriaTotal } from "@/lib/analysis/criteria-total";
import { parseJsonResponseSafely } from "@/lib/http/safe-json-response";
import { SPK_LEGAL_DISCLAIMER } from "@/lib/legal/spk-disclaimer";

const ACCENT_BLUE = "#22b7ff";

const QUICK_PICK_ASSETS: AssetSelectionPayload[] = [
  { ticker: "TUPRS", yahooSymbol: "TUPRS.IS", assetClass: "equity_bist", exchange: "BIST", currency: "TRY" },
  { ticker: "THYAO", yahooSymbol: "THYAO.IS", assetClass: "equity_bist", exchange: "BIST", currency: "TRY" },
  { ticker: "AAPL", yahooSymbol: "AAPL", assetClass: "equity_us", exchange: "NASDAQ/NYSE", currency: "USD" },
  { ticker: "TSLA", yahooSymbol: "TSLA", assetClass: "equity_us", exchange: "NASDAQ/NYSE", currency: "USD" },
];

const COMPLIANCE_DISCLAIMER = SPK_LEGAL_DISCLAIMER;

type PanelMode = "compare" | "discover";
type MatrixMetricLabel =
  | "Karar Simülasyonu"
  | "Risk Görselleştirme"
  | "Davranışsal Hata Analizi"
  | "Senaryo Tabanlı Analiz"
  | "Karar Öncesi Check Mekanizması";

interface ComparisonMatrix {
  assets: string[];
  metrics: {
    label: MatrixMetricLabel;
    values: Record<string, number | null>;
  }[];
}

interface MetricConfig {
  key: keyof UniversalMetrics;
  matrixLabel: MatrixMetricLabel;
}

type DiscoverHorizon = "short" | "long";

type ShortPresetKey =
  | "dengeli"
  | "hizli_hareket"
  | "kurumsal_takip"
  | "katalizor_odakli"
  | "teknik_kurumsal_teyit"
  | "dusuk_gurultu";

type LongPresetKey =
  | "dengeli"
  | "kaliteli_sirket"
  | "ucuz_hisse"
  | "enflasyona_karsi"
  | "sermaye_disiplini"
  | "bist_ozgu_firsat"
  | "kalite_uygun_fiyat";

type DiscoverProfilePreset = {
  key: string;
  label: string;
  summary: string;
  weights: {
    teknikMomentum?: number;
    kurumsalAkis?: number;
    katalizorTakvimi?: number;
    kazancKalitesi?: number;
    sermayeTahsisi?: number;
    degerleme?: number;
    bistOzgu?: number;
  };
};

interface CompareCardData {
  symbol: string;
  marketType: StockMarketType;
  criteriaValues: Array<{
    criterion: AnalysisCriterion;
    value: number | null;
  }>;
  totalScore: number | null;
  balanceScore: number;
  isFallback: boolean;
  hasCriticalDataGap: boolean;
  fallbackReasons: string[];
}

type TimeHorizon = AnalyzeRequest["timeHorizon"];

const METRIC_CONFIG: MetricConfig[] = [
  { key: "risk", matrixLabel: "Karar Simülasyonu" },
  { key: "return", matrixLabel: "Risk Görselleştirme" },
  { key: "liquidity", matrixLabel: "Davranışsal Hata Analizi" },
  {
    key: "diversification",
    matrixLabel: "Senaryo Tabanlı Analiz",
  },
  {
    key: "calmness",
    matrixLabel: "Karar Öncesi Check Mekanizması",
  },
];

const MODE_OPTIONS: Array<{ key: PanelMode; label: string }> = [
  { key: "compare", label: "Karşılaştır" },
  { key: "discover", label: "Profil Keşfet" },
];

const HORIZON_OPTIONS: Array<{ value: DiscoverHorizon; label: string }> = [
  { value: "short", label: "Kısa Vade" },
  { value: "long", label: "Uzun Vade" },
];

const TIME_HORIZON_OPTIONS: Array<{ value: TimeHorizon; label: string }> = [
  { value: "1mo", label: "Kısa Vade (1-4 hafta)" },
  { value: "1y", label: "Uzun Vade (3-12 ay)" },
];

const SHORT_DISCOVER_PRESETS: Record<ShortPresetKey, DiscoverProfilePreset> = {
  dengeli: {
    key: "dengeli",
    label: "Dengeli",
    summary: "Kısa vadede üç metriğe eşit ağırlık verir.",
    weights: { teknikMomentum: 33.33, katalizorTakvimi: 33.33, kurumsalAkis: 33.34 },
  },
  hizli_hareket: {
    key: "hizli_hareket",
    label: "Hızlı Hareket Yakalıyorum",
    summary: "Teknik hareketi önceliklendirir.",
    weights: { teknikMomentum: 65, katalizorTakvimi: 25, kurumsalAkis: 10 },
  },
  kurumsal_takip: {
    key: "kurumsal_takip",
    label: "Kurumsal Takip Ediyorum",
    summary: "Kurumsal akış teyidini önceliklendirir.",
    weights: { kurumsalAkis: 65, teknikMomentum: 20, katalizorTakvimi: 15 },
  },
  katalizor_odakli: {
    key: "katalizor_odakli",
    label: "Katalizör Odaklıyım",
    summary: "Yakın tarihli katalizör etkisini öne alır.",
    weights: { katalizorTakvimi: 65, kurumsalAkis: 25, teknikMomentum: 10 },
  },
  teknik_kurumsal_teyit: {
    key: "teknik_kurumsal_teyit",
    label: "Teknik + Kurumsal Teyit",
    summary: "Teknik ve kurumsal teyidi birlikte arar.",
    weights: { teknikMomentum: 50, kurumsalAkis: 40, katalizorTakvimi: 10 },
  },
  dusuk_gurultu: {
    key: "dusuk_gurultu",
    label: "Düşük Gürültü",
    summary: "Gürültüyü azaltmak için kurumsal/katalizör dengesini öne çıkarır.",
    weights: { kurumsalAkis: 50, katalizorTakvimi: 35, teknikMomentum: 15 },
  },
};

const LONG_DISCOVER_PRESETS: Record<LongPresetKey, DiscoverProfilePreset> = {
  dengeli: {
    key: "dengeli",
    label: "Dengeli",
    summary: "Uzun vadede dört metriğe eşit ağırlık verir.",
    weights: { kazancKalitesi: 25, sermayeTahsisi: 25, degerleme: 25, bistOzgu: 25 },
  },
  kaliteli_sirket: {
    key: "kaliteli_sirket",
    label: "Kaliteli Şirket Arıyorum",
    summary: "Kazanç kalitesi ve sermaye tahsisini önceliklendirir.",
    weights: { kazancKalitesi: 50, sermayeTahsisi: 30, degerleme: 10, bistOzgu: 10 },
  },
  ucuz_hisse: {
    key: "ucuz_hisse",
    label: "Ucuz Hisse Arıyorum",
    summary: "Değerleme odaklı, kalite destekli seçim yapar.",
    weights: { degerleme: 55, kazancKalitesi: 25, bistOzgu: 15, sermayeTahsisi: 5 },
  },
  enflasyona_karsi: {
    key: "enflasyona_karsi",
    label: "Enflasyona Karşı Kazanayım",
    summary: "BIST özgü metriklere ve kazanç kalitesine odaklanır.",
    weights: { bistOzgu: 50, kazancKalitesi: 25, degerleme: 15, sermayeTahsisi: 10 },
  },
  sermaye_disiplini: {
    key: "sermaye_disiplini",
    label: "Sermaye Disiplini",
    summary: "Sermaye tahsisi kalitesini öne alır.",
    weights: { sermayeTahsisi: 55, kazancKalitesi: 30, degerleme: 10, bistOzgu: 5 },
  },
  bist_ozgu_firsat: {
    key: "bist_ozgu_firsat",
    label: "BIST Özgü Fırsat",
    summary: "BIST özgü koşulları merkezde tutar.",
    weights: { bistOzgu: 60, degerleme: 20, kazancKalitesi: 15, sermayeTahsisi: 5 },
  },
  kalite_uygun_fiyat: {
    key: "kalite_uygun_fiyat",
    label: "Kalite + Uygun Fiyat",
    summary: "Kalite ve değerleme dengesini öne çıkarır.",
    weights: { kazancKalitesi: 40, degerleme: 35, sermayeTahsisi: 15, bistOzgu: 10 },
  },
};

type ShortFilters = {
  momentumTolerance: "low" | "medium" | "high";
  catalystExpectation: "near" | "mid" | "irrelevant";
  institutionalConfirmation: "required" | "preferred" | "irrelevant";
  liquidityNeed: "low" | "medium" | "high";
};

type LongFilters = {
  riskSensitivity: "low" | "medium" | "high";
  growthExpectation: "value" | "balanced" | "growth";
  fxSensitivity: "tl_strength" | "neutral" | "tl_weakness";
  minMarketCap: "bist30" | "bist100" | "all";
};

const DEFAULT_SHORT_FILTERS: ShortFilters = {
  momentumTolerance: "medium",
  catalystExpectation: "mid",
  institutionalConfirmation: "preferred",
  liquidityNeed: "medium",
};

const DEFAULT_LONG_FILTERS: LongFilters = {
  riskSensitivity: "medium",
  growthExpectation: "balanced",
  fxSensitivity: "neutral",
  minMarketCap: "bist100",
};

const PANEL_CARD = "tools-card rounded-xl border border-slate-200/80 bg-slate-50/70 p-4";

const GLASS_CHIP =
  "tools-chip border border-slate-200 bg-white/90 transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm";

const HEATMAP_TONES = ["heat-tone-high", "heat-tone-mid", "heat-tone-low"] as const;

function parseErrorMessage(payload: unknown, fallbackMessage: string): string {
  if (typeof payload !== "object" || payload === null) return fallbackMessage;
  if (!("error" in payload)) return fallbackMessage;
  const candidate = payload.error;
  return typeof candidate === "string" && candidate.trim().length > 0 ? candidate : fallbackMessage;
}

function hasFetchSupport(): boolean {
  return typeof fetch === "function";
}

function createAbortControllerSafe(): AbortController | null {
  if (typeof AbortController === "undefined") return null;
  try {
    return new AbortController();
  } catch {
    return null;
  }
}

function getRequestSignal(controller: AbortController | null): AbortSignal | undefined {
  return controller?.signal;
}

function isRequestAborted(controller: AbortController | null): boolean {
  return Boolean(controller?.signal.aborted);
}

function clampScore(value: number): number {
  return Math.max(1, Math.min(10, value));
}

function formatIsoDateTime(iso: string | undefined): string {
  if (!iso) return "Bilinmiyor";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Bilinmiyor";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed);
}

function hasCriticalMetricGap(asset: NormalizedAsset | undefined): boolean {
  void asset;
  return false;
}

function mapCatalogClassToAssetClass(assetClass: CatalogAssetClass): AssetClass {
  if (assetClass === "equity_bist" || assetClass === "equity_us") return AssetClass.Equity;
  if (assetClass === "crypto") return AssetClass.Crypto;
  if (assetClass === "commodity") return AssetClass.Commodity;
  if (assetClass === "fx") return AssetClass.FX;
  if (assetClass === "etf_us") return AssetClass.Fund;
  return AssetClass.Unknown;
}

function marketTypeFromSelection(asset: AssetSelectionPayload | undefined, symbol: string): StockMarketType {
  if (asset?.assetClass === "equity_bist") return "BIST";
  if (asset?.assetClass === "equity_us") return "US";
  return symbol.toUpperCase().endsWith(".IS") ? "BIST" : "US";
}

function criterionScore(asset: NormalizedAsset | undefined, criterion: AnalysisCriterion): number | null {
  return asset ? resolveCriterionDisplayScore(asset, criterion) : null;
}

function createComparisonMatrix(assets: NormalizedAsset[]): ComparisonMatrix {
  const symbols = assets.map((asset) => asset.symbol);

  const metrics = METRIC_CONFIG.map((config) => {
    const values = assets.reduce<Record<string, number | null>>((acc, asset) => {
      const metricValue = asset.metrics[config.key];
      acc[asset.symbol] = typeof metricValue === "number" ? clampScore(metricValue) : null;
      return acc;
    }, {});

    return {
      label: config.matrixLabel,
      values,
    };
  });

  return { assets: symbols, metrics };
}

function heatCellTone(metricLabel: MatrixMetricLabel, score: number): string {
  const decisionScore = metricLabel === "Karar Simülasyonu" ? 11 - score : score;
  const toneIndex = decisionScore >= 8 ? 0 : decisionScore >= 5 ? 1 : 2;
  return HEATMAP_TONES[toneIndex];
}

function rowAnimationStyle(index: number): CSSProperties {
  return { animationDelay: `${index * 100}ms` };
}

function generateCompareInsightLines(matrix: ComparisonMatrix): string[] {
  if (matrix.assets.length < 2) {
    return ["Ham veri gösterimi için en az iki varlık girin."];
  }

  const riskMetric = matrix.metrics.find((metric) => metric.label === "Karar Simülasyonu");
  const returnMetric = matrix.metrics.find((metric) => metric.label === "Risk Görselleştirme");

  if (!riskMetric || !returnMetric) {
    return ["Ham veri gösterimi için metrik verisi eksik."];
  }

  const formatMetric = (value: number | null | undefined): string =>
    typeof value === "number" ? value.toFixed(1) : "Veri yok";

  return matrix.assets.slice(0, 5).map((asset) => {
    const returnValue = returnMetric.values[asset];
    const riskValue = riskMetric.values[asset];
    return `${asset} → Getiri Metriği: ${formatMetric(returnValue)}, Risk Metriği: ${formatMetric(riskValue)}, Oynaklık Bandı: ${formatMetric(riskValue)}`;
  });
}

function compareCriterionDisplayLabel(criterion: AnalysisCriterion): string {
  return criterion.id === "kurumsal_akis" ? "Hacim Dinamiği" : criterion.label;
}

function activeDiscoverPresetMap(horizon: DiscoverHorizon): Record<string, DiscoverProfilePreset> {
  return horizon === "short" ? SHORT_DISCOVER_PRESETS : LONG_DISCOVER_PRESETS;
}

function defaultPresetKeyByHorizon(horizon: DiscoverHorizon): string {
  return horizon === "short" ? "dengeli" : "dengeli";
}

function applyShortFilterModifiers(
  weights: DiscoverProfilePreset["weights"],
  filters: ShortFilters
): DiscoverProfilePreset["weights"] {
  const next = {
    teknikMomentum: weights.teknikMomentum ?? 0,
    kurumsalAkis: weights.kurumsalAkis ?? 0,
    katalizorTakvimi: weights.katalizorTakvimi ?? 0,
  };

  if (filters.momentumTolerance === "low") next.teknikMomentum = Math.max(0, next.teknikMomentum - 10);
  if (filters.momentumTolerance === "high") next.teknikMomentum += 10;

  if (filters.catalystExpectation === "near") next.katalizorTakvimi += 10;
  if (filters.catalystExpectation === "irrelevant") next.katalizorTakvimi = Math.max(0, next.katalizorTakvimi - 10);

  if (filters.institutionalConfirmation === "required") next.kurumsalAkis += 10;
  if (filters.institutionalConfirmation === "irrelevant") next.kurumsalAkis = Math.max(0, next.kurumsalAkis - 10);

  if (filters.liquidityNeed === "high") next.kurumsalAkis += 5;
  if (filters.liquidityNeed === "low") next.teknikMomentum += 5;

  return next;
}

function applyLongFilterModifiers(
  weights: DiscoverProfilePreset["weights"],
  filters: LongFilters
): DiscoverProfilePreset["weights"] {
  const next = {
    kazancKalitesi: weights.kazancKalitesi ?? 0,
    sermayeTahsisi: weights.sermayeTahsisi ?? 0,
    degerleme: weights.degerleme ?? 0,
    bistOzgu: weights.bistOzgu ?? 0,
  };

  if (filters.riskSensitivity === "low") next.degerleme += 8;
  if (filters.riskSensitivity === "high") next.kazancKalitesi += 8;

  if (filters.growthExpectation === "value") next.degerleme += 10;
  if (filters.growthExpectation === "growth") next.kazancKalitesi += 10;

  if (filters.fxSensitivity === "tl_weakness") next.bistOzgu += 10;
  if (filters.fxSensitivity === "tl_strength") next.degerleme += 6;

  if (filters.minMarketCap === "bist30") next.sermayeTahsisi += 8;

  return next;
}

export default function UniversalAssetComparisonPanel() {
  const [mode, setMode] = useState<PanelMode>("compare");
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizon | "">("");
  const [unsupportedAssetMessage, setUnsupportedAssetMessage] = useState<string | null>(null);

  const [selectedCompareAssets, setSelectedCompareAssets] = useState<AssetSelectionPayload[]>([]);
  const [compareRequested, setCompareRequested] = useState(false);

  const handleCompareSelectionChange = (assets: AssetSelectionPayload[]) => {
    setSelectedCompareAssets(assets);
    if (assets.length > 0) {
      setUnsupportedAssetMessage(null);
    }
    if (assets.length < 2) {
      setCompareRequested(false);
    }
  };

  const [catalogData, setCatalogData] = useState<AssetsApiResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisData, setAnalysisData] = useState<AnalyzeResponse | null>(null);

  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryData, setDiscoveryData] = useState<DiscoverResponse | null>(null);
  const [discoverProgressText, setDiscoverProgressText] = useState<string | null>(null);
  const [discoverHorizon, setDiscoverHorizon] = useState<DiscoverHorizon>("short");
  const [selectedDiscoverPresetKey, setSelectedDiscoverPresetKey] = useState<string>(defaultPresetKeyByHorizon("short"));
  const [shortFilters, setShortFilters] = useState<ShortFilters>(DEFAULT_SHORT_FILTERS);
  const [longFilters, setLongFilters] = useState<LongFilters>(DEFAULT_LONG_FILTERS);
  const [advancedSettingsOpen, setAdvancedSettingsOpen] = useState(false);
  const [discoveryRequested, setDiscoveryRequested] = useState(false);
  const [discoverRunNonce, setDiscoverRunNonce] = useState(0);
  const [discoverMinFitThreshold, setDiscoverMinFitThreshold] = useState(70);
  const discoverRequestVersionRef = useRef(0);

  useEffect(() => {
    const controller = createAbortControllerSafe();
    setCatalogError(null);

    if (!hasFetchSupport()) {
      setCatalogData(null);
      setCatalogError("Bu tarayıcı veri isteği (fetch) desteği sunmuyor.");
      return () => controller?.abort();
    }

    fetch("/api/assets", { signal: getRequestSignal(controller) })
      .then(async (response) => {
        const { payload, parseError } = await parseJsonResponseSafely(response);
        if (!response.ok) {
        throw new Error(parseErrorMessage(payload, "Varlık listesi şu an alınamadı. Lütfen birkaç saniye içinde tekrar deneyin."));
        }
        if (payload === null) {
          throw new Error(
            parseError
              ? `Varlık kataloğu yanıtı çözümlenemedi: ${parseError}`
              : "Varlık kataloğu yanıtı boş geldi."
          );
        }
        return AssetsApiResponseSchema.parse(payload);
      })
      .then((data) => setCatalogData(data))
      .catch((error: unknown) => {
        if (isRequestAborted(controller)) return;
        setCatalogData(null);
      setCatalogError(error instanceof Error ? error.message : "Varlık listesi şu an alınamadı. Lütfen birkaç saniye içinde tekrar deneyin.");
      });

    return () => controller?.abort();
  }, []);

  useEffect(() => {
    if (mode !== "compare") return;
    if (!catalogData) return;
    if (!compareRequested) return;
    if (!timeHorizon) return;

    if (selectedCompareAssets.length < 2) {
      setAnalysisData(null);
      setAnalysisError(null);
      setAnalysisLoading(false);
      return;
    }

    const parsedAssets: AnalyzeRequest["assets"] = selectedCompareAssets.map((asset) => ({
      symbol: asset.ticker,
      originalInput: asset.ticker,
      class: mapCatalogClassToAssetClass(asset.assetClass),
    }));
    if (parsedAssets.length === 0) {
      setAnalysisData(null);
      setAnalysisError(null);
      setAnalysisLoading(false);
      return;
    }

    const controller = createAbortControllerSafe();
    setAnalysisLoading(true);
    setAnalysisError(null);

    if (!hasFetchSupport()) {
      setAnalysisData(null);
      setAnalysisLoading(false);
      setAnalysisError("Tarayıcınız bu analiz adımını desteklemiyor. Daha güncel bir tarayıcıyla tekrar deneyebilirsiniz.");
      return () => controller?.abort();
    }

    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assets: parsedAssets, timeHorizon, analysisMode: "compare" }),
      signal: getRequestSignal(controller),
    })
      .then(async (response) => {
        const { payload, parseError } = await parseJsonResponseSafely(response);
        if (!response.ok) {
          throw new Error(parseErrorMessage(payload, "Karşılaştırma sonucu şu an alınamadı. Seçimlerinizi koruduk, lütfen tekrar deneyin."));
        }
        if (payload === null) {
          throw new Error(
            parseError
              ? `Karşılaştırma yanıtı işlenirken bir sorun oluştu: ${parseError}`
              : "Karşılaştırma yanıtı boş döndü. Lütfen tekrar deneyin."
          );
        }
        return AnalyzeResponseSchema.parse(payload);
      })
      .then((data) => {
        setAnalysisData(data);
        setAnalysisLoading(false);
      })
      .catch((error: unknown) => {
        if (isRequestAborted(controller)) return;
        setAnalysisData(null);
        setAnalysisLoading(false);
      setAnalysisError(error instanceof Error ? error.message : "Karşılaştırma sonucu şu an alınamadı. Seçimlerinizi koruduk, lütfen tekrar deneyin.");
      });

    return () => controller?.abort();
  }, [catalogData, compareRequested, mode, selectedCompareAssets, timeHorizon]);

  useEffect(() => {
    setSelectedDiscoverPresetKey(defaultPresetKeyByHorizon(discoverHorizon));
    setShortFilters(DEFAULT_SHORT_FILTERS);
    setLongFilters(DEFAULT_LONG_FILTERS);
  }, [discoverHorizon]);

  const discoverPresetMap = useMemo(() => activeDiscoverPresetMap(discoverHorizon), [discoverHorizon]);
  const selectedDiscoverPreset =
    discoverPresetMap[selectedDiscoverPresetKey] ?? discoverPresetMap[defaultPresetKeyByHorizon(discoverHorizon)];

  const discoverProfileWeights = useMemo(() => {
    if (!selectedDiscoverPreset) return {};
    if (discoverHorizon === "short") {
      return applyShortFilterModifiers(selectedDiscoverPreset.weights, shortFilters);
    }
    return applyLongFilterModifiers(selectedDiscoverPreset.weights, longFilters);
  }, [discoverHorizon, longFilters, selectedDiscoverPreset, shortFilters]);

  const discoverMinMarketCap = useMemo<"bist30" | "bist100" | "all">(() => {
    if (discoverHorizon === "long") return longFilters.minMarketCap;
    return "all";
  }, [discoverHorizon, longFilters.minMarketCap]);

  useEffect(() => {
    if (mode !== "discover") return;
    if (!selectedDiscoverPreset) return;
    if (!discoveryRequested) return;
    if (typeof EventSource === "undefined") {
      setDiscoveryError("Tarayıcı SSE (EventSource) desteği sunmuyor.");
      return;
    }

    const params = new URLSearchParams({
      horizon: discoverHorizon,
      weights: JSON.stringify(discoverProfileWeights),
      minMarketCap: discoverMinMarketCap,
    });

    setDiscoveryLoading(true);
    setDiscoveryError(null);
    setDiscoverProgressText(null);

    const activeVersion = ++discoverRequestVersionRef.current;
    let source: EventSource | null = null;
    const debounceTimer = setTimeout(() => {
      if (discoverRequestVersionRef.current !== activeVersion) return;

      source = new EventSource(`/api/discover/stream?${params.toString()}`);

      source.addEventListener("progress", (event) => {
        if (discoverRequestVersionRef.current !== activeVersion) return;
        try {
          const payload = JSON.parse((event as MessageEvent<string>).data) as { message?: string };
          if (payload.message) setDiscoverProgressText(payload.message);
        } catch {
          // no-op
        }
      });

      source.addEventListener("result", (event) => {
        if (discoverRequestVersionRef.current !== activeVersion) return;
        try {
          const payload = JSON.parse((event as MessageEvent<string>).data);
          const parsed = DiscoverResponseSchema.parse(payload);
          setDiscoveryData(parsed);
          setDiscoveryLoading(false);
          source?.close();
        } catch (error: unknown) {
          setDiscoveryData(null);
          setDiscoveryLoading(false);
      setDiscoveryError(
        error instanceof Error
          ? error.message
          : "Profil keşif sonucu şu an okunamadı. Ayarlarınızı koruduk, birkaç saniye sonra tekrar deneyebilirsiniz."
      );
          source?.close();
        }
      });

      source.addEventListener("error", (event) => {
        if (discoverRequestVersionRef.current !== activeVersion) return;
        const payload = (event as MessageEvent<string>).data;
        if (payload) {
          try {
            const parsed = JSON.parse(payload) as { message?: string };
            if (parsed.message) {
              setDiscoveryError(parsed.message);
            }
          } catch {
      setDiscoveryError("Profil keşif akışı kısa süreli kesildi. Ayarlarınız korunuyor; tekrar deneyebilirsiniz.");
          }
        } else {
      setDiscoveryError("Profil keşif akışı kısa süreli kesildi. Ayarlarınız korunuyor; tekrar deneyebilirsiniz.");
        }
        setDiscoveryLoading(false);
        source?.close();
      });
    }, 300);

    return () => {
      clearTimeout(debounceTimer);
      if (source) source.close();
    };
  }, [discoverHorizon, discoverMinMarketCap, discoverProfileWeights, discoverRunNonce, discoveryRequested, mode, selectedDiscoverPreset]);

  const assets = useMemo(() => analysisData?.assets ?? [], [analysisData?.assets]);
  const matrix = useMemo(() => createComparisonMatrix(assets), [assets]);
  const insightLines = useMemo(() => generateCompareInsightLines(matrix), [matrix]);
  const activeCompareHorizon: TimeHorizon = timeHorizon === "" ? "1y" : timeHorizon;
  const compareCards = useMemo<CompareCardData[]>(
    () =>
      matrix.assets.map((assetSymbol) => {
        const sourceAsset = assets.find((asset) => asset.symbol === assetSymbol);
        const selection = selectedCompareAssets.find((asset) => asset.ticker.toUpperCase() === assetSymbol.toUpperCase());
        const marketType = marketTypeFromSelection(selection, assetSymbol);
        const activeCriteria = resolveAnalysisCriteria({ timeHorizon: activeCompareHorizon, marketType });
        const criteriaValues = activeCriteria.map((criterion) => ({
          criterion,
          value: criterionScore(sourceAsset, criterion),
        }));
        const hasCriticalDataGap = hasCriticalMetricGap(sourceAsset);
        const comparableMetrics: number[] = criteriaValues
          .map((entry) => entry.value)
          .filter((value): value is number => typeof value === "number");
        const balanceScore =
          hasCriticalDataGap || comparableMetrics.length === 0
            ? Number.NEGATIVE_INFINITY
            : comparableMetrics.reduce((sum, item) => sum + item, 0) / comparableMetrics.length;
        const totalScore = hasCriticalDataGap ? null : computeCriteriaTotal(criteriaValues.map((entry) => entry.value));

        return {
          symbol: assetSymbol,
          marketType,
          criteriaValues,
          totalScore,
          balanceScore,
          isFallback: Boolean(sourceAsset?.computation?.isFallback),
          hasCriticalDataGap,
          fallbackReasons: sourceAsset?.computation?.fallbackReasons ?? [],
        };
      }),
    [activeCompareHorizon, assets, matrix.assets, selectedCompareAssets]
  );
  const neutralMetricsSummary = useMemo(() => {
    const highSignals = compareCards.flatMap((card) => {
      const highCriteria = card.criteriaValues
        .filter(
          (entry) =>
            typeof entry.value === "number" &&
            entry.value >= 7 &&
            (entry.criterion.id === "teknik_momentum" || entry.criterion.id === "katalizor_takvimi")
        )
        .map((entry) => compareCriterionDisplayLabel(entry.criterion).toLocaleLowerCase("tr-TR"));

      if (highCriteria.length === 0) return [];
      return [{ symbol: card.symbol, metrics: Array.from(new Set(highCriteria)) }];
    });

    if (highSignals.length === 0) {
      return "Seçili hisselerde teknik momentum ve katalizör takvimi metrikleri benzer bantlarda görünmektedir.";
    }

    const highlightedSymbols = highSignals.slice(0, 2).map((item) => item.symbol);
    const uniqueMetrics = Array.from(new Set(highSignals.flatMap((item) => item.metrics))).slice(0, 2);

    const symbolsText = highlightedSymbols.join(" ve ");
    const metricsText = uniqueMetrics.join(" veya ");

    return `Seçtiğiniz hisseler arasında ${symbolsText} varlıklarının ${metricsText} metrikleri yüksek değerlerde görünmektedir.`;
  }, [compareCards]);

  const actionableInsightItems = useMemo(() => {
    const scoredCards = compareCards.filter((card): card is CompareCardData & { totalScore: number } => typeof card.totalScore === "number");

    if (scoredCards.length === 0) {
      return [
        "Etiket: Veri Kapsamı · Bu turda yeterli skor oluşmadı. Karşılaştırmayı güçlendirmek için farklı hisse kombinasyonları deneyebilirsiniz.",
      ];
    }

    const sorted = [...scoredCards].sort((a, b) => b.totalScore - a.totalScore);
    const top = sorted[0];
    const bottom = sorted[sorted.length - 1];
    const scoreSpread = top.totalScore - bottom.totalScore;

    const momentumLeader = scoredCards
      .map((card) => {
        const momentum = card.criteriaValues.find((entry) => entry.criterion.id === "teknik_momentum")?.value;
        return {
          symbol: card.symbol,
          value: typeof momentum === "number" ? momentum : Number.NEGATIVE_INFINITY,
        };
      })
      .sort((a, b) => b.value - a.value)[0];

    const insights: string[] = [
      `Etiket: Öne Çıkan Varlık · ${top.symbol} toplam puanda ${top.totalScore.toFixed(1)} ile üst bantta konumlanıyor.`,
    ];

    if (scoreSpread >= 1) {
      insights.push(
        `Etiket: Ayrışma Seviyesi · En yüksek ve en düşük puan arasında ${scoreSpread.toFixed(1)} puan fark var; karar öncesi kriter bazında ikinci bir kontrol önerilir.`
      );
    }

    if (momentumLeader && Number.isFinite(momentumLeader.value)) {
      insights.push(
        `Etiket: Momentum Sinyali · ${momentumLeader.symbol} teknik momentumda ${momentumLeader.value.toFixed(1)} puan ile dikkat çekiyor.`
      );
    }

    return insights.slice(0, 3);
  }, [compareCards]);

  const compareTransparencyNotes = useMemo(() => {
    const provider = analysisData?.meta?.provider;
    const fetchedAt = analysisData?.meta?.fetchedAtIso;
    const fallbackCount = compareCards.filter((card) => card.isFallback).length;

    return [
      `Veri kaynağı: ${provider ?? "Sağlayıcı bilgisi bu istekte paylaşılmadı"}`,
      `Veri çekim zamanı: ${formatIsoDateTime(fetchedAt)}`,
      fallbackCount > 0
        ? `Tahmin/Proxy notu: ${fallbackCount} varlıkta eksik veri nedeniyle proxy veya sınıf temelli tahmin kullanıldı.`
        : "Tahmin/Proxy notu: Bu karşılaştırmada proxy kullanımına ihtiyaç duyulmadı.",
      "Önemli: Skorlar karar destek amaçlıdır; yatırım tavsiyesi değildir.",
    ];
  }, [analysisData?.meta?.fetchedAtIso, analysisData?.meta?.provider, compareCards]);

  const discoverTransparencyNotes = useMemo(() => {
    const snapshot = discoveryData?.macroSnapshot;
    const sourceLabel =
      snapshot?.source === "tcmb_evds_live"
        ? "TCMB EVDS canlı"
        : snapshot?.source === "last_known_fallback"
          ? "Son bilinen değer (fallback)"
          : "Bilinmiyor";

    return [
      `Makro veri kaynağı: ${sourceLabel}`,
      `Makro veri zamanı: ${formatIsoDateTime(snapshot?.fetchedAtIso)}`,
      `Makro çarpan notu: Politika faizi değişimi profil uyum skoruna katsayı olarak yansıtılır (kaynak: ${sourceLabel}).`,
      "Önemli: Profil eşleşme skoru tavsiye değildir; yalnızca karar çerçevesi üretir.",
    ];
  }, [discoveryData?.macroSnapshot]);

  const discoverResults = useMemo(() => discoveryData?.results ?? [], [discoveryData]);
  const discoverFilteredRows = useMemo(() => {
    return discoverResults
      .filter((row) => row.profileFitScore >= discoverMinFitThreshold)
      .sort((left, right) => {
        const leftName = left.name?.trim() || left.symbol;
        const rightName = right.name?.trim() || right.symbol;
        return leftName.localeCompare(rightName, "tr", { sensitivity: "base" });
      });
  }, [discoverMinFitThreshold, discoverResults]);
  const discoverTopRows = useMemo(() => discoverFilteredRows.slice(0, 12), [discoverFilteredRows]);

  const title = mode === "compare" ? "Hisseleri Aynı Çerçevede Karşılaştırın" : "Aradığınız Profile Yakın Hisseleri Keşfedin";

  const dataError =
    mode === "compare"
      ? unsupportedAssetMessage ?? catalogError ?? analysisError
      : catalogError ?? discoveryError;

  const isLoading = mode === "compare" ? analysisLoading : discoveryLoading;
  const shouldRenderCompareOutputs = mode !== "compare" || !unsupportedAssetMessage;
  const compareStepReady = timeHorizon !== "";
  const canSubmitCompare = compareStepReady && selectedCompareAssets.length >= 2;
  const showCompareResults = mode === "compare" && compareRequested && Boolean(analysisData) && shouldRenderCompareOutputs;
  const showDiscoveryResults = mode === "discover" && discoveryRequested && !discoveryLoading && Boolean(discoveryData);

  function handleDiscoverPresetChange(nextValue: string): void {
    if (!(nextValue in discoverPresetMap)) return;
    setSelectedDiscoverPresetKey(nextValue);
    setDiscoveryRequested(false);
    setDiscoveryData(null);
    setDiscoveryError(null);
  }

  function handleStartCompare(): void {
    if (!canSubmitCompare) return;
    setCompareRequested(true);
    setAnalysisError(null);
  }

  function handleDiscoverHorizonChange(next: DiscoverHorizon): void {
    setDiscoverHorizon(next);
    setAdvancedSettingsOpen(false);
    setDiscoveryRequested(false);
    setDiscoveryData(null);
    setDiscoveryError(null);
  }

  function handleRunDiscover(): void {
    setDiscoveryRequested(true);
    setDiscoveryData(null);
    setDiscoveryError(null);
    setDiscoverProgressText(null);
    setDiscoverRunNonce((current) => current + 1);
  }

  return (
    <section className="tools-panel-shell relative w-full max-w-full overflow-x-hidden rounded-[30px] border border-slate-200 bg-slate-50/75 p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)] sm:p-6">

      <div className="relative z-10">
        <div className="mx-auto w-full max-w-4xl overflow-hidden text-center">
          <div className="flex justify-center">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white/90 p-1">
              {MODE_OPTIONS.map((option) => {
                const isActive = option.key === mode;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setMode(option.key)}
                    className={`tools-mode-btn min-h-[44px] rounded-lg px-4 py-2 font-display text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
                      isActive
                        ? "tools-mode-btn--active border border-sky-600 bg-sky-100 text-sky-900"
                        : "tools-mode-btn--idle text-slate-700 hover:text-sky-700"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2">
            <h2 className="tools-hero-title mx-auto w-full max-w-[90%] text-balance text-center font-display text-[clamp(0.9rem,2.2vw,1.45rem)] font-bold leading-[1.2] tracking-[0.006em] text-sky-950 md:max-w-[86%]">
              {title}
            </h2>
          </div>
        </div>

        <div className="mx-auto mt-6 max-w-3xl space-y-3">
          {mode === "compare" ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-white/90 p-3 shadow-sm">
                <label className="block space-y-1">
                  <span className="font-display text-[11px] text-slate-700">Adım 1 · Yatırım ufku</span>
                  <select
                    value={timeHorizon}
                    onChange={(event) => {
                      const value = event.target.value as TimeHorizon;
                      setTimeHorizon(value);
                      setCompareRequested(false);
                      setAnalysisData(null);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    <option value="" disabled>
                      Önce yatırım ufkunu seçin
                    </option>
                    {TIME_HORIZON_OPTIONS.map((option) => (
                      <option key={`horizon:${option.value}`} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {compareStepReady ? (
                <div className="relative z-[90] rounded-xl border border-slate-200 bg-white/90 p-3 shadow-sm">
                  <p className="mb-2 font-display text-[11px] text-slate-700">Adım 2 · Hisse ekleme</p>
                  <AssetSearchInput
                    selectedAssets={selectedCompareAssets}
                    onSelectionChange={handleCompareSelectionChange}
                    onUnsupportedAsset={() => {
                      setUnsupportedAssetMessage("Şu anda yalnızca BIST ve ABD hisseleri destekleniyor. Seçiminizi buna göre güncelleyebilirsiniz.");
                      setSelectedCompareAssets([]);
                      setAnalysisData(null);
                      setCompareRequested(false);
                    }}
                    maxSelection={5}
                  />
                  <div className="relative z-10 mt-3 flex flex-wrap gap-2">
                    {QUICK_PICK_ASSETS.map((asset) => (
                      <button
                        key={`quick-pick:${asset.ticker}`}
                        type="button"
                        onClick={() => {
                          setSelectedCompareAssets((prev) => {
                            if (prev.some((item) => item.ticker === asset.ticker) || prev.length >= 5) return prev;
                            setUnsupportedAssetMessage(null);
                            return [...prev, asset];
                          });
                        }}
                        className="min-h-[44px] rounded-full border border-slate-200 bg-white px-3 py-1 font-display text-[11px] tracking-[0.03em] text-slate-900 transition-all hover:-translate-y-0.5 hover:border-sky-500 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                      >
                        {asset.ticker} ekle
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {canSubmitCompare ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleStartCompare}
                    className="min-h-[44px] rounded-xl border border-sky-700 bg-sky-700 px-4 py-2 font-display text-sm font-semibold text-white transition hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    Adım 3 · Hisseleri Karşılaştır
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white/90 p-3 shadow-sm">
                <label className="block space-y-1">
                  <span className="font-display text-[11px] text-slate-700">Adım 1 · Profil ufku</span>
                  <select
                    value={discoverHorizon}
                    onChange={(event) => handleDiscoverHorizonChange(event.target.value as DiscoverHorizon)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    {HORIZON_OPTIONS.map((option) => (
                      <option key={`discover-horizon:${option.value}`} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-sm">
                <div className="mb-3 flex items-center gap-2 text-slate-700">
                  <SlidersHorizontal className="h-4 w-4" />
                  <p className="font-display text-xs font-semibold tracking-[0.08em]">Adım 2 · Profil seçimi</p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.values(discoverPresetMap).map((preset) => {
                    const isActive = selectedDiscoverPreset?.key === preset.key;
                    return (
                      <button
                        key={`preset-card:${preset.key}`}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => handleDiscoverPresetChange(preset.key)}
                        className={`min-h-[44px] rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
                          isActive
                            ? "border-sky-600 bg-sky-50 text-sky-900"
                            : "border-slate-300 bg-white text-slate-800 hover:border-slate-400"
                        }`}
                      >
                        <p className="font-display text-sm font-semibold">{preset.label}</p>
                        <p className="mt-1 text-xs text-slate-600">{preset.summary}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-xl border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setAdvancedSettingsOpen((current) => !current)}
                    className="flex min-h-[44px] w-full items-center justify-between px-3 py-2 font-display text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    <span>Adım 3 · Gelişmiş Ayarlar</span>
                    <span>{advancedSettingsOpen ? "−" : "+"}</span>
                  </button>

                  {advancedSettingsOpen ? (
                    <div className="grid gap-3 border-t border-slate-300 px-3 py-3 md:grid-cols-2">
                      {discoverHorizon === "short" ? (
                        <>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Momentum Toleransı</span>
                            <select
                              value={shortFilters.momentumTolerance}
                              onChange={(event) => {
                                setShortFilters((current) => ({ ...current, momentumTolerance: event.target.value as ShortFilters["momentumTolerance"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="low">Düşük</option>
                              <option value="medium">Orta</option>
                              <option value="high">Yüksek</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Katalizör Beklentisi</span>
                            <select
                              value={shortFilters.catalystExpectation}
                              onChange={(event) => {
                                setShortFilters((current) => ({ ...current, catalystExpectation: event.target.value as ShortFilters["catalystExpectation"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="near">Yakın (7 gün)</option>
                              <option value="mid">Orta (7-30 gün)</option>
                              <option value="irrelevant">Önemsiz</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Kurumsal Teyit</span>
                            <select
                              value={shortFilters.institutionalConfirmation}
                              onChange={(event) => {
                                setShortFilters((current) => ({ ...current, institutionalConfirmation: event.target.value as ShortFilters["institutionalConfirmation"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="required">Zorunlu</option>
                              <option value="preferred">Tercih Edilir</option>
                              <option value="irrelevant">Önemsiz</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Nakde Çevirme</span>
                            <select
                              value={shortFilters.liquidityNeed}
                              onChange={(event) => {
                                setShortFilters((current) => ({ ...current, liquidityNeed: event.target.value as ShortFilters["liquidityNeed"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="low">Düşük</option>
                              <option value="medium">Orta</option>
                              <option value="high">Yüksek</option>
                            </select>
                          </label>
                        </>
                      ) : (
                        <>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Risk Hassasiyeti</span>
                            <select
                              value={longFilters.riskSensitivity}
                              onChange={(event) => {
                                setLongFilters((current) => ({ ...current, riskSensitivity: event.target.value as LongFilters["riskSensitivity"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="low">Düşük</option>
                              <option value="medium">Orta</option>
                              <option value="high">Yüksek</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Büyüme Beklentisi</span>
                            <select
                              value={longFilters.growthExpectation}
                              onChange={(event) => {
                                setLongFilters((current) => ({ ...current, growthExpectation: event.target.value as LongFilters["growthExpectation"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="value">Değer Odaklı</option>
                              <option value="balanced">Dengeli</option>
                              <option value="growth">Büyüme Odaklı</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Döviz Hassasiyeti</span>
                            <select
                              value={longFilters.fxSensitivity}
                              onChange={(event) => {
                                setLongFilters((current) => ({ ...current, fxSensitivity: event.target.value as LongFilters["fxSensitivity"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="tl_strength">TL Güçlenme</option>
                              <option value="neutral">Nötr</option>
                              <option value="tl_weakness">TL Zayıflama</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-display text-[11px] text-slate-700">Minimum Piyasa Değeri</span>
                            <select
                              value={longFilters.minMarketCap}
                              onChange={(event) => {
                                setLongFilters((current) => ({ ...current, minMarketCap: event.target.value as LongFilters["minMarketCap"] }));
                                setDiscoveryRequested(false);
                                setDiscoveryData(null);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-display text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                            >
                              <option value="bist30">BIST30</option>
                              <option value="bist100">BIST100</option>
                              <option value="all">Tümü</option>
                            </select>
                          </label>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>

                <p className="mt-3 text-xs text-slate-700">{selectedDiscoverPreset?.summary}</p>

                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunDiscover}
                    className="min-h-[44px] rounded-xl border border-sky-700 bg-sky-700 px-4 py-2 font-display text-sm font-semibold text-white transition hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    Adım 4 · Profili Tara
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {isLoading && ((mode === "compare" && compareRequested) || (mode === "discover" && discoveryRequested)) ? (
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mx-auto mt-4 flex max-w-3xl items-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs text-slate-900"
          >
            <LoaderCircle className="h-4 w-4 animate-spin" style={{ color: ACCENT_BLUE }} />
            {mode === "compare"
              ? "Verileriniz karşılaştırılıyor, bu işlem birkaç saniye sürebilir…"
              : discoverProgressText ?? "Profil eşleştirmesi hazırlanıyor, lütfen bekleyin…"}
          </div>
        ) : null}

        {dataError && ((mode === "compare" && compareRequested) || (mode === "discover" && discoveryRequested)) ? (
          <div
            role="alert"
            aria-live="assertive"
            className="mx-auto mt-4 max-w-3xl rounded-xl border border-warning/40 bg-warning-container/25 px-3 py-2 text-xs text-warning"
          >
            İşlem şu an tamamlanamadı: {dataError}
          </div>
        ) : null}

          <div className="mx-auto mt-6 max-w-6xl space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-4">
          {showCompareResults ? (
            <>
              <div className={PANEL_CARD}>
                <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-slate-700">Seçili Kriterlere Göre Metrik Dağılım Özeti</p>
                <p className="mt-2 text-sm text-slate-800">{neutralMetricsSummary}</p>
              </div>

              <div className={PANEL_CARD}>
                <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-black">Karşılaştırılan Varlık Kartları</p>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {compareCards.map((card, index) => (
                    <article key={`compare-card:${card.symbol}`} className={`${GLASS_CHIP} tools-premium-copy animate-fade-in-left rounded-xl p-4`} style={rowAnimationStyle(index)}>
                      <div className="flex items-center justify-between">
                        <h4 className="tools-card-asset-symbol">{card.symbol}</h4>
                        {card.isFallback ? (
                          <span
                            className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                            title={
                              card.hasCriticalDataGap
                                ? "Bu varlıkta veri yetersiz. Puanlar karşılaştırma yerine nötr gösterimde tutulur."
                                : card.fallbackReasons.length > 0
                                  ? `Fallback nedenleri: ${card.fallbackReasons.join(", ")}`
                                  : "Bu veri sınıf ortalamasından üretilmiştir."
                            }
                          >
                            ℹ️
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-2">
                        <div className="flex items-center justify-between text-slate-900">
                          <span className="tools-card-score-label">FINCOGNIS PUAN</span>
                          <span className="tools-card-score-value">
                            {card.totalScore === null ? "Veri yetersiz" : card.totalScore.toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 space-y-2 text-sm">
                        {card.criteriaValues.map(({ criterion, value }) => {
                          const toneLabel: MatrixMetricLabel =
                            criterion.sourceMetric === "return"
                              ? "Risk Görselleştirme"
                              : criterion.sourceMetric === "liquidity"
                                ? "Davranışsal Hata Analizi"
                                : criterion.sourceMetric === "diversification"
                                  ? "Senaryo Tabanlı Analiz"
                                  : criterion.sourceMetric === "calmness"
                                    ? "Karar Öncesi Check Mekanizması"
                                    : "Karar Simülasyonu";

                          return (
                            <div key={`${card.symbol}:${criterion.id}`} className="flex items-center justify-between gap-2 text-black">
                              <div className="flex-1">
                                <span className="tools-card-metric-label">{compareCriterionDisplayLabel(criterion)}</span>
                              </div>
                              {value === null ? (
                                <span className="rounded-md border border-slate-200 px-2 py-0.5 text-sm font-medium text-black">Veri yok</span>
                              ) : (
                                <span className={`tools-card-metric-value rounded-md border px-2 py-0.5 ${heatCellTone(toneLabel, value)}`}>
                                  {value.toFixed(1)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div className={PANEL_CARD}>
                <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-slate-700">Eyleme Dönük İçgörüler</p>
                <div className="mt-3 space-y-2">
                  {actionableInsightItems.map((line, index) => (
                    <p key={`insight:${index}`} className={`${GLASS_CHIP} rounded-lg px-3 py-2 text-sm text-slate-900`}>
                      {line}
                    </p>
                  ))}
                  {insightLines.length > 0 ? (
                    <p className="rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-xs text-slate-700">
                      Referans notu: Ham metrik satırları karşılaştırma bütünlüğünü korumak için arka planda tutulur.
                    </p>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}

          {mode === "compare" && compareRequested && !analysisLoading && !analysisData && !analysisError ? (
            <div className={PANEL_CARD}>
                <p className="text-sm text-slate-700">Bu denemede karşılaştırma sonucu üretilemedi. Seçimlerinizi gözden geçirip tekrar deneyebilirsiniz.</p>
            </div>
          ) : null}

          {showDiscoveryResults ? (
            <>
              <div className={PANEL_CARD}>
                <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-slate-700">Profil Keşif Çıktısı</p>
                <p className="mt-2 text-sm text-slate-800">Tarama Evreni: Tüm BIST hisseleri (.IS doğrulamalı)</p>
                <p className="mt-1 text-xs text-slate-700">
                  Taranan hisse: {discoveryData?.totalScanned ?? 0} · Cache: {discoveryData?.cached ? `Evet (${discoveryData.cacheAge})` : "Hayır"}
                </p>
                {discoveryData?.macroSnapshot ? (
                  <>
                    <p className="mt-1 text-xs text-slate-700">
                      Makro Snapshot: Politika faizi %{discoveryData.macroSnapshot.policyRate.toFixed(2)} · Kaynak: {discoveryData.macroSnapshot.source}
                    </p>
                    {discoveryData.macroSnapshot.source === "last_known_fallback" ? (
                      <p className="mt-1 text-xs text-amber-700">
                        Politika faizi: %{discoveryData.macroSnapshot.policyRate.toFixed(0)} (son bilinen değer — canlı TCMB verisi bekleniyor)
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>

              <div className={PANEL_CARD}>
                <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-slate-700">Uygun Varlıklar</p>
                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                  <label className="block text-xs text-slate-700" htmlFor="discover-threshold">
                    Eşik Filtreleme (Kullanıcı kontrollü): En az Uyum skoru {discoverMinFitThreshold}
                  </label>
                  <input
                    id="discover-threshold"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={discoverMinFitThreshold}
                    onChange={(event) => setDiscoverMinFitThreshold(Number(event.target.value))}
                    className="mt-2 min-h-[44px] w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-600">
                    Bu liste sıralama/tavsiye üretmez; yalnızca belirlediğiniz eşiğe göre görünümü filtreler.
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {discoverTopRows.map((row, index) => (
                    <article key={`discover:${row.symbol}`} className={`${GLASS_CHIP} animate-fade-in-left rounded-xl p-4`} style={rowAnimationStyle(index)}>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-lg font-semibold text-slate-900">{row.symbol}</h4>
                        <span className="rounded-md border border-sky-300 bg-sky-100 px-2 py-1 font-data text-xs text-sky-900">
                          Uyum {row.profileFitScore.toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">{row.name} · {row.sector}</p>
                      <p className="mt-2 text-sm text-slate-800">En yüksek skor alan metrik: {row.highlightMetric}</p>
                      {row.macroPenaltyApplied ? (
                        <p className="mt-2 text-xs text-amber-700">⚠️ Bu hisse mevcut faiz ortamında düşük ağırlık aldı.</p>
                      ) : null}
                      {row.dataWarning ? <p className="mt-2 text-xs text-slate-700">{row.dataWarning}</p> : null}
                    </article>
                  ))}
                </div>
                {discoverTopRows.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-700">Belirlediğiniz eşik değerinde gösterilecek varlık bulunamadı.</p>
                ) : null}
              </div>
            </>
          ) : null}

          <div className={PANEL_CARD}>
            <p className="font-display text-[11px] font-semibold tracking-[0.08em] text-slate-700">Uyum ve Şeffaflık Önizlemesi</p>
            <ul className="mt-2 space-y-1 text-sm text-slate-800">
              {(mode === "discover" ? discoverTransparencyNotes : compareTransparencyNotes).map((note, index) => (
                <li key={`transparency:${index}`} className="rounded-lg border border-slate-200 bg-white/80 px-3 py-2">
                  {note}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-slate-800">{mode === "discover" ? discoveryData?.disclaimer ?? COMPLIANCE_DISCLAIMER : COMPLIANCE_DISCLAIMER}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

