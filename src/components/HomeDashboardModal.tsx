import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Globe,
  Hammer,
  Landmark,
  Palette,
  Settings,
  Share2,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { APP_THEMES, getAppTheme, type AppThemeId } from '../theme/appTheme';
import { PromoShowreelPlayer } from './PromoShowreelPlayer';

interface HomeDashboardModalProps {
  open: boolean;
  onClose: () => void;
  onEnterBuilder: () => void;
  onEnterFxSetup?: () => void;
  onOpenStageSets: () => void;
  onEnterLiveConsole: () => void;
  onOpenUserGuide: () => void;
  onOpenSettings: () => void;
  onShareStageLink?: () => void;
  shareCopied?: boolean;
  appTheme: AppThemeId;
  onChangeAppTheme: (theme: AppThemeId) => void;
  blockCount?: number;
}

export const HomeDashboardModal: React.FC<HomeDashboardModalProps> = ({
  open,
  onClose,
  onEnterBuilder,
  onEnterFxSetup,
  onOpenStageSets,
  onEnterLiveConsole,
  onOpenUserGuide,
  onOpenSettings,
  onShareStageLink,
  shareCopied = false,
  appTheme,
  onChangeAppTheme,
  blockCount = 0,
}) => {
  const { language, setLanguage, t } = useI18n();
  if (!open) return null;

  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isAr = language === 'ar';

  const modeCards = [
    {
      id: 'builder',
      num: '01',
      title: t.card1Title.replace(/^\d+\.\s*/, ''),
      desc: t.card1Desc,
      action: t.card1Action,
      icon: Hammer,
      primary: true,
      onClick: onEnterBuilder,
    },
    {
      id: 'fx_setup',
      num: '02',
      title:
        language === 'ar'
          ? 'إعداد الليزر والأجهزة'
          : language === 'fr'
          ? 'Calibrage FX & Rig'
          : language === 'de'
          ? 'FX- & Rig-Setup'
          : 'FX & Rig Setup',
      desc:
        language === 'ar'
          ? 'عاير تناظر الأشعة والمرايا العاكسة، فعّل إيقاف الليزر على الجماد، وزّع DMX وارفع فيديو لشاشات LED.'
          : language === 'fr'
          ? 'Alignez la symétrie des faisceaux, réglez l’occlusion solide, le patch DMX et vos vidéos LED.'
          : language === 'de'
          ? 'Richte Strahl-Symmetrie, Solid-Stop-Okklusion, DMX-Patch und LED-Videoloops präzise aus.'
          : 'Align beam symmetry, toggle solid-stop laser occlusion, configure DMX patches & upload unlimited LED videos.',
      action:
        language === 'ar'
          ? 'افتح المعايرة'
          : language === 'fr'
          ? 'Ouvrir FX Setup'
          : language === 'de'
          ? 'FX Setup öffnen'
          : 'Open FX Setup',
      icon: Sparkles,
      primary: false,
      onClick: onEnterFxSetup ?? onEnterBuilder,
    },
    {
      id: 'console',
      num: '03',
      title: t.card3Title.replace(/^\d+\.\s*/, ''),
      desc: t.card3Desc,
      action: t.card3Action,
      icon: Sliders,
      primary: false,
      onClick: onEnterLiveConsole,
    },
  ];

  const shareLabel = shareCopied
    ? isAr
      ? 'تم نسخ الرابط!'
      : 'Link Copied!'
    : isAr
    ? 'مشاركة رابط المسرح'
    : language === 'fr'
    ? 'Partager le lien'
    : language === 'de'
    ? 'Bühnen-Link teilen'
    : 'Share Stage Link';

  const themeHeading = isAr
    ? 'المظهر'
    : language === 'fr'
    ? 'Thème'
    : language === 'de'
    ? 'Design'
    : 'Theme';

  const pickModePrompt = isAr
    ? 'اختر أحد الأوضاع الثلاثة للبدء'
    : language === 'fr'
    ? 'Choisissez un mode pour commencer'
    : language === 'de'
    ? 'Wähle einen der drei Modi zum Starten'
    : 'Choose a workspace mode to begin';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.homeTitle}
      className="fixed inset-0 z-40 flex flex-col overflow-hidden"
      style={{
        backgroundColor: theme.bgHex,
        color: isLight ? '#0f172a' : '#f1f5f9',
      }}
    >
      {/* Top Studio Header Bar */}
      <header
        className="w-full shrink-0 border-b px-4 sm:px-8 py-3 safe-area-header"
        style={{
          backgroundColor: theme.panelHex,
          borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.09)',
        }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Brand Wordmark */}
          <div className="order-1 flex items-center gap-3 min-w-0">
            <span
              className="font-display text-xl sm:text-2xl font-bold tracking-wider whitespace-nowrap"
              dir="ltr"
              style={{ color: isLight ? '#0f172a' : '#ffffff' }}
            >
              BEYOND<span style={{ color: theme.accentHex }}>3D</span>
            </span>
            <span
              className={`hidden md:inline text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}
            >
              {t.homeTitle}
            </span>
          </div>

          {/* Theme Swatches + Language Switcher (row 2 on mobile, inline on sm+/desktop) */}
          <div className="order-3 sm:order-2 w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 sm:gap-3 sm:ms-auto">
            {/* 5-Theme Selector */}
            <div
              role="group"
              aria-label={themeHeading}
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border ${
                isLight ? 'bg-slate-100 border-slate-300' : 'bg-white/5 border-white/12'
              }`}
            >
              <Palette
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: theme.accentHex }}
              />
              <span
                className={`hidden md:inline text-[11px] font-medium me-1 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {themeHeading}
              </span>
              {APP_THEMES.map((item) => {
                const active = item.id === appTheme;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeAppTheme(item.id)}
                    aria-pressed={active}
                    aria-label={isAr ? item.labelAr : item.label}
                    title={isAr ? item.labelAr : item.label}
                    className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                      active ? 'scale-110 ring-2 ring-offset-1' : 'opacity-75 hover:opacity-100 hover:scale-105'
                    }`}
                    style={{
                      background: item.swatch,
                      border: '1px solid rgba(255,255,255,0.4)',
                      boxShadow: active ? `0 0 0 2px ${item.accentHex}` : undefined,
                    }}
                  />
                );
              })}
            </div>

            {/* EN / FR / DE / AR Language Selector */}
            <div
              role="group"
              aria-label={t.languageLabel}
              className={`flex items-center gap-0.5 p-0.5 rounded-lg border ${
                isLight ? 'bg-slate-100 border-slate-300' : 'bg-white/5 border-white/12'
              }`}
            >
              <Globe
                className="w-3.5 h-3.5 mx-1 sm:mx-1.5 shrink-0"
                style={{ color: theme.accentHex }}
              />
              {SUPPORTED_LANGUAGES.map((item) => {
                const active = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    aria-pressed={active}
                    aria-label={`${item.nativeName} (${item.shortLabel})`}
                    className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'shadow-sm'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    style={
                      active
                        ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                        : undefined
                    }
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Settings + Close (row 1 end on mobile & desktop) */}
          <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={t.quickSettings}
              className={`h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-white/5 hover:bg-white/12 border-white/12 text-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
              <span className="hidden sm:inline">{t.quickSettings}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-200/80 hover:bg-slate-300 text-slate-700'
                  : 'bg-white/8 hover:bg-white/16 text-slate-300 hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content Container */}
      <div className="flex-1 min-h-0 overflow-y-auto console-scroll">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-5 sm:py-6 flex flex-col gap-6">
          {/* Dominant Focal Anchor: Live Looping Promotional Trailer Video */}
          <PromoShowreelPlayer language={language} accentHex={theme.accentHex} />

          {/* Section Heading + Single Primary CTA */}
          <div
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b"
            style={{
              borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.09)',
            }}
          >
            <div>
              <h1
                className="font-display text-xl sm:text-2xl font-bold tracking-tight"
                style={{ color: isLight ? '#0f172a' : '#ffffff' }}
              >
                {pickModePrompt}
              </h1>
              <p
                className={`mt-1 text-xs sm:text-sm max-w-2xl ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {t.homeSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onEnterBuilder}
              className="px-5 py-2.5 rounded-lg font-display text-sm font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentFgHex,
              }}
            >
              <span>{t.enterStudioCta}</span>
              <ArrowRight className={`w-4 h-4 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* 3 Primary Workflow Modes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {modeCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onClick}
                  className={`group p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                    isAr ? 'text-right' : 'text-left'
                  }`}
                  style={{
                    backgroundColor: theme.panelHex,
                    borderColor: card.primary
                      ? theme.accentHex
                      : isLight
                      ? 'rgba(15,23,42,0.12)'
                      : 'rgba(255,255,255,0.1)',
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className="w-5 h-5 shrink-0"
                        style={{ color: theme.accentHex }}
                      />
                      <span
                        className={`text-xs font-mono-tabular ${
                          isLight ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {card.num}
                      </span>
                    </div>
                    <h2
                      className="mt-3 font-display text-base sm:text-lg font-bold"
                      style={{ color: isLight ? '#0f172a' : '#ffffff' }}
                    >
                      {card.title}
                    </h2>
                    <p
                      className={`mt-1.5 text-xs sm:text-sm leading-relaxed ${
                        isLight ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {card.desc}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1.5 text-xs font-display font-bold"
                    style={{ color: theme.accentHex }}
                  >
                    <span>{card.action}</span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        isAr ? 'rotate-180 group-hover:-translate-x-0.5' : 'group-hover:translate-x-0.5'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Secondary Utility Links Strip (Clean Hairline, Unboxed) */}
          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{
              borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.08)',
            }}
          >
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <button
                type="button"
                onClick={onOpenStageSets}
                className={`flex items-center gap-1.5 font-semibold cursor-pointer hover:underline ${
                  isLight ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                <span>{t.card2Action}</span>
              </button>

              <button
                type="button"
                onClick={onOpenUserGuide}
                className={`flex items-center gap-1.5 font-semibold cursor-pointer hover:underline ${
                  isLight ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                <span>{t.quickGuide}</span>
              </button>

              {onShareStageLink && (
                <button
                  type="button"
                  onClick={onShareStageLink}
                  disabled={blockCount === 0}
                  className={`flex items-center gap-1.5 font-semibold cursor-pointer hover:underline disabled:opacity-40 disabled:cursor-not-allowed ${
                    isLight ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                  <span>{shareLabel}</span>
                </button>
              )}
            </div>

            <span className={isLight ? 'text-slate-500' : 'text-slate-500'}>
              {blockCount > 0
                ? `${blockCount} ${t.items}`
                : isAr
                ? 'جاهز للتصميم على الحاسوب والآيباد والهاتف'
                : 'Desktop · iPad · iPhone Ready'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
