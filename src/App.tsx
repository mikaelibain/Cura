import { initialHistory, changeHistory } from './boardHistory';
import { blockCanvasShortcut, finishTitleEdit, type TitleEdit } from './canvas/keyboard';
import { clampPosition, clampDelta, contains, overlaps, findPlacement, resizeUniform, resizeFrame, rotatedBounds, union, fitContentFrame, placeBoardCard, boardAtPoint, findOpenPlacement, findColumnPlacement, outsideBoardPositions, resizeProductEdge, resizeHandles, isCorner, type ResizeHandle, type Rect } from './canvas/geometry';
import { pasteCopies } from './canvas/clipboard';
import { duplicateBoardLayout,findBoardSpace } from './canvas/boardDuplicate';
import { visitorBoardSnapshot } from './devView.mjs';
import { fitFramedText } from './textFit';
import { displayProductTitle } from './canvas/productTitle';
import { productLabelUnit } from './canvas/productTypography';
import { normalizeLayeredTemplates } from './templateLayout.mjs';
import { lazy, Suspense, useEffect, useLayoutEffect, useReducer, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { snapshotRates, priceRate, summarizeProductCosts, type RateSnapshot } from './priceSnapshot';
import { defaultCropForPiece, makePieceSearchImage, makeSearchImage } from './imageProcessing';
import type { ImageCrop } from './imageProcessing';
import { convertSize, formatCurrency } from './sizeConversion';
import { boardTemplates, closetCategories, closetCategoryFor, imageShapes, itemStyles, layoutPresets, productCategory, resolveBoardStyle, resolveItemPresentation } from './presentation';
import type { BoardPresentation, BoardStyleOverrides, BoardTemplateId, ItemPresentation, LayoutPreset } from './presentation';
import { moveItemsBetweenBoards } from './boardUx';
import { bulkBoardDeleteLabel, deleteBoardsAndContents, dissolveBoardsPreservingItems, toggleBoardSelection } from './boardSelection';
import { advanceCanvasGesture, CANVAS_TOUCH_DRAG_THRESHOLD, canStartObjectGesture, canvasWheelPan, clearCanvasGesture, gestureMatches, selectionAfterItemTap, startCanvasGesture } from './canvasGesture';
import type { CanvasGesture, CanvasGestureKind } from './canvasGesture';
import { compactCanvas, COMPACT_FIT_ZOOM, phoneWidth, columnsCamera } from './canvas/responsiveLayout';
import { slideUnits } from './canvas/slide';
import { boardUnit, cameraReach, frameCanvas, fromPageCorner, growPage, isArranged, itemUnit, makeWay, moveUnits, needsTidying, roomFor, sectionUnit, settleResize, settleZoom, showBoard, tidyUnits, unitsAt, workArea, type Frame, type Offsets, type Page, type Rest, type Unit } from './canvas/workspace';
import { respectCanvasLocks } from './canvas/lockProtection';
import { captureBoardMove, applyBoardMove, type BoardMoveSnapshot } from './canvas/boardMove';
import { captureBoardResize, resizeBoardFrame, projectBoardResize, applyBoardResize, boardHeaderLayout, boardHeaderWidth, fitBoardHeader, type BoardHeaderLayout, type BoardResizeSnapshot, type ResizeTarget } from './canvas/boardResize';
import { watchShopping } from './shoppingTotals';
import { count, isLeftOut, openStore, quietHeader, setLeftOutOfTotals } from './counts';
import { loadSavedLinks, removeSavedLink } from './savedLinks';
import { TEMPLATES_ON } from './features';
import { openFeedback } from './Feedback';
import { FindProduct } from './FindProduct';
import { SharePanel, defaultSharePrivacy, visibility, SHARE_COPY_KEY, type SharePrivacy } from './ShareView';
import { sanitizeShareSnapshot, type PublicShareSnapshot } from './publicShare.mjs';
import { addsPastBoardLimit, BOARD_FULL_MESSAGE, MAX_BOARD_ITEMS } from './canvas/boardLimit';
import { PictureSearch } from './PictureSearch';
import { downloadBoardsCopy } from './Recovery';
import { budgetGap, homeCurrency, moneyWithCode } from './money';
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM, clampCameraToPage, fitCameraToRect, revealCameraRect, pinchGeometry, pinchViewport, semanticZoomState, zoomViewportAt } from './viewportTransform';
import { canvasSelectionAnnouncement, emptyCanvasSelection, marqueeCanvasSelection, normalizeCanvasSelection } from './canvasSelection';
import type { CanvasSelection, ItemSelectionBounds } from './canvasSelection';
import { canvasActivationIntent, shouldOpenProductLink, opensOnPrimaryTouch } from './canvasActivation';
import { copyBoardToCanvas, copyItemsToCanvas, createSharedCollection, makeEditableCopy, saveCollectionReference, sharedIntentFor } from './sharing';
import type { SavedCollectionReference, SharedCollection, SharedIntent } from './sharing';
import { normalizeBrandDisplay, normalizeRetailerDisplay, retailerFromProductUrl } from './commerceRegistry';
import { hasValidProductPrice } from './pricePresentation';
import { canonicalImportKey, freshQuotaState, normalizeQuotaState, quotaStatus, recordSuccessfulImport, registerFreeAccount } from './importQuota';
import type { ImportQuotaState } from './importQuota';
import type { CanvasTemplate } from './templates';
import { isTemplatePlaceholder, productItems, replaceTemplatePlaceholder } from './templateProducts';
import { moveSectionFromSnapshot, removeSection, sectionSnapshot } from './sections';
import type { CanvasSection, SectionStyle } from './sections';

type Availability = '' | 'Normal availability' | 'Low in stock' | 'Plenty in stock' | 'Out of stock';

export type Item = {
  id: string;
  title: string;
  brand: string;
  retailer?: string;
  sourceUrl: string;
  canonicalProductId?: string;
  variantId?: string;
  resolutionStatus?: 'RESOLVED' | 'PARTIAL' | 'UNRESOLVED';
  importStatus?: string;
  currencyAssumed?: boolean;
  fieldSources?: Record<string, string>;
  fieldConfidence?: Record<string, string>;
  imageUrl: string;
  imageIsGuess?: boolean;
  imageOptions?: string[];
  brokenImages?: Record<string, number>;
  price: number | null;
  purchasePrice?: number;
  priceEstimated?: boolean;
  priceStale?: boolean;
  priceInfo?: Record<string, unknown>;
  estimateLow?: number;
  estimateHigh?: number;
  priceManual?: boolean;
  titleManual?: boolean;
  brandManual?: boolean;
  colorManual?: boolean;
  sizeManual?: boolean;
  priceReference?: string;
  currency: string;
  fxSnapshot?: RateSnapshot;
  color: string;
  size: string;
  colorOptions: string[];
  sizeOptions: string[];
  availability: Availability;
  availabilityVerified?: boolean;
  scale?: number;
  templateMarker?: { content: string; x: number; y: number; width: number; height: number; fontSize: number };
  templateCardSize?: { width: number; imageHeight: number };
  cardSize?: { width: number; imageHeight: number; height?: number };
  placeholder?: { label: string; helperText?: string; category?: string; treatment?: 'product' | 'hero' | 'compact' };
  locked?: boolean;
  bought?: boolean;
  isLoading?: boolean;
  isUserImage?: boolean;
  autoPlaced?: boolean;
  lastChecked?: string;
  priceHistory?: { checkedAt: string; price: number }[];
  // The price when it was first saved. Checking the price again never changes it.
  firstPrice?: { price: number; currency: string; savedAt: string };
  priceCheckedAt?: string;
  presentation?: ItemPresentation;
  notes: string;
  unsure: boolean;
  x: number;
  y: number;
  createdAt: string;
};

export type BoardElement = {
  id: string;
  type: 'image' | 'text' | 'shape' | 'decoration';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  zIndex?: number;
  content?: string;
  imageUrl?: string;
  color?: string;
  shape?: 'rectangle' | 'circle' | 'line' | 'sparkle' | 'stroke';
  textPreset?: 'clean' | 'soft' | 'bold' | 'technical' | 'elegant';
  textSize?: 'small' | 'medium' | 'large';
  textAlign?: 'left' | 'center' | 'right';
  textScale?: number;
  textFrame?: 'pill' | 'rectangle' | 'bubble';
  textFrameFill?: string;
  textCurve?: 'arch';
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: number;
  lineHeight?: number;
  locked?: boolean;
};

export type Outfit = {
  id: string;
  name: string;
  itemIds: string[];
  budget: number | null;
  budgetCurrency?: string;
  color?: string;
  customWidth?: number;
  customHeight?: number;
  headerLayout?: BoardHeaderLayout;
  customLeft?: number;
  customTop?: number;
  presentation?: BoardPresentation;
  styleOverrides?: BoardStyleOverrides;
  elements?: BoardElement[];
  preserveWhenEmpty?: boolean;
  fitGroupedContents?: boolean;
  clipContents?: boolean;
  locked?: boolean;
  // Who shared the board this one was copied from.
  copiedFrom?: string;
};

export type Board = {
  items: Item[];
  outfits: Outfit[];
  canvasSize?: Page;
  locked?: boolean;
  sections?: CanvasSection[];
  collectionId?: string;
  ownerId?: string;
  sourceCollectionId?: string;
};

type SizeSystem = 'US/CA' | 'UK' | 'EU' | 'AU';
type SizePreference = { system: SizeSystem; value: string };
type SizePreferences = {
  generalClothing?: SizePreference;
  tops?: SizePreference;
  bottoms?: SizePreference;
  dresses?: SizePreference;
  shoes?: SizePreference;
};

type UserSettings = {
  height: string;
  weight: string;
  age: string;
  bust: string;
  waist: string;
  hips: string;
  location: string;
  preferredCurrency: string;
  measurementSystem: string;
  skipBulkDeleteConfirmation: boolean;
  skipBoardDeleteConfirmation: boolean;
  skipExternalLinkConfirmation: boolean;
  convertItemPrices: boolean;
  conversionDefaultVersion?: number;
  sizePreferences: SizePreferences;
  preferredSize?: string;
  sizeRegion?: SizeSystem;
  topSize?: string;
  bottomSize?: string;
  dressSize?: string;
  shoeSize?: string;
};

type Viewport = { x: number; y: number; zoom: number };
type PointerPosition = { x: number; y: number };
type PinchGesture = { pointerIds: [number, number]; viewport: Viewport; midpoint: PointerPosition; distance: number };
type DragState = {
  id: string;
  start: PointerPosition;
  itemX: number;
  itemY: number;
  sourceOutfitId?: string;
  sourceBounds?: { left: number; top: number; width: number; height: number };
  members: { id: string; x: number; y: number }[];
  bounds: Rect | null;
  nodes: HTMLElement[];
  frames: {id:string;locked?:boolean;rect:Rect}[];
  zoom: number;
  pending?: {x:number;y:number;clientX:number;clientY:number};
};
type ResizeState = { id: string; startX: number; startY: number; scale: number; corner: ResizeHandle; x: number; y: number; width: number; height: number; artHeight: number; cardSize?: Item['cardSize']; parentFrame?: Rect; zoom: number };
type OutfitResizeState = { id: string; startX: number; startY: number; zoom: number; corner: ResizeHandle; snapshot: BoardResizeSnapshot;
  next: Rect; preview: Map<HTMLElement,string>; frame: HTMLElement | null; cards: Map<string,HTMLElement>; elements: Map<string,HTMLElement> };
type LayoutSizes = Record<string, number>;
type OutfitDragState = { id: string; start: PointerPosition; zoom: number; snapshot: BoardMoveSnapshot };
type BoardElementTarget = { outfitId: string; elementId: string };
type BoardElementDragState = { outfitId: string; elementId: string; start: PointerPosition; x: number; y: number };
type BoardElementResizeState = { outfitId: string; elementId: string; start: PointerPosition; width: number; height: number; x: number; y: number; corner:'nw'|'ne'|'sw'|'se'; textScale?: number; proportional?: boolean; parentHeight?: number; parentWidth?: number; bounds:Rect };
type SelectionState = { start: PointerPosition; current: PointerPosition; base: CanvasSelection; additive: boolean; itemsOnly?: boolean };
type CanvasMode = 'pan' | 'select';
type VisualMatch = { title: string; link: string; source: string; thumbnail: string; price: string; currency?: string; priceEstimated?: boolean; priceStatus?: 'checking' | 'ready' | 'unavailable' };
type MatchPicker = { itemId: string; status: 'loading' | 'ready' | 'error'; matches: VisualMatch[]; message: string };
type ImageIntentPicker = { itemId: string; pieces: string[] };
type PieceSearchReview = { sourceItemId: string; sourceImageUrl: string; searchImageUrl?: string; pieces: string[]; index: number; createdIds: string[]; status: 'loading' | 'ready' | 'error'; matches: VisualMatch[]; message: string; matchKind?: 'original' | 'alternatives'; crop?: ImageCrop; adjustingCrop?: boolean };
type QuickAdd = { x: number; y: number; position: PointerPosition; boardId?: string; scale?: number };
type SelectionMenu = { x: number; y: number };
type ItemMenu = { id: string; x: number; y: number };
type BoardMenu = { id: string; x: number; y: number };
type ImagePicker = { itemId: string; imageUrls: string[]; status: 'ready' | 'loading' | 'error'; message: string };
type DeletionRequest = { itemIds: string[]; outfitId?: string; boardIds?: string[] };
type DropPreview = {targetId:string|null; itemId:string; itemIds:string[]; removing:boolean};
type QuotaPrompt = { reason: 'signup-required' | 'monthly-limit'; pendingUrl: string; waiting?: number };
// Links left over when the imports ran out. They wait in this tab, so signing in does not lose them.
const WAITING_LINKS_KEY = 'cura-waiting-links';
const touchTipKey = 'cura-touch-tip-v1';
const touchTip = 'Hold an empty spot to add something. Tap a thing to pick it, then drag it.';
const noPrice = 'Price unavailable';

// v3 intentionally starts with a clean board and removes every earlier board store.
export const storageKey = 'cura-link-only-board-v3';
const SITE_REFUSED_MESSAGE = 'That link may be unsafe or isn’t allowed in Cura, so it wasn’t added.';
const retiredStorageKeys = ['thread-shopping-canvas-v1', 'thread-shopping-canvas-v2', 'thread-shopping-canvas-v3', 'cura-link-only-board-v1', 'cura-link-only-board-v2'];
const userSettingsKey = 'thread-shopping-canvas-user-settings';
const exchangeRateCacheKey = 'cura-exchange-rates-v1';
const sharedCollectionsKey = 'cura-shared-collections-v1';
const savedCollectionsKey = 'cura-saved-collection-references-v1';
const sharedIntentKey = 'cura-pending-shared-intent-v1';
const visitorIdKey = 'cura-local-owner-id-v1';
const importQuotaKey = 'cura-import-quota-v1';
const cardWidth = 218;
const cardHeight = 390;
const boardPalette = ['#849c72', '#b28b79', '#7f98ab', '#a58091', '#9d956b'];
const clothingPartOptions = ['Top', 'Skirt', 'Pants / jeans', 'Shorts', 'Dress / jumpsuit', 'Outerwear', 'Shoes', 'Bag', 'Accessories'];
// ISO 4217 currencies, excluding currencies issued by broadly sanctioned jurisdictions.
const currencyOptions = [
  'AED', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BZD',
  'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP', 'CRC', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS',
  'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KRW',
  'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR',
  'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RWF', 'SAR', 'SBD',
  'SCR', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'STN', 'SZL', 'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD',
  'UYU', 'UZS', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW',
].sort();
const alphaSizes = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL'];
const sizeSystems: SizeSystem[] = ['US/CA', 'UK', 'EU', 'AU'];
const regionalClothingSizes: Record<SizeSystem, string[]> = {
  'US/CA': ['00', '0', '2', '4', '6', '8', '10', '12', '14', '16', '18', '20'],
  UK: ['2', '4', '6', '8', '10', '12', '14', '16', '18', '20', '22', '24'],
  EU: ['30', '32', '34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'],
  AU: ['2', '4', '6', '8', '10', '12', '14', '16', '18', '20', '22', '24'],
};
const regionalShoeSizes: Record<SizeSystem, string[]> = {
  'US/CA': ['4', '4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', '10.5', '11', '12', '13', '14'],
  UK: ['2', '2.5', '3', '3.5', '4', '4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8', '9', '10', '11', '12'],
  EU: ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48'],
  AU: ['4', '4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', '11', '12', '13', '14'],
};

const DEFAULT_CANVAS_SIZE = { width: 1800, height: 1400 };
/** The page grows by itself as far as this, which is also the most that can be shared. */
const MAX_CANVAS_SIZE = { width: 12000, height: 12000 };
const emptyBoard: Board = { items: [], outfits: [], canvasSize: DEFAULT_CANVAS_SIZE };

const defaultSettings: UserSettings = {
  height: '',
  weight: '',
  age: '',
  bust: '',
  waist: '',
  hips: '',
  location: '',
  preferredCurrency: 'USD',
  measurementSystem: 'imperial',
  skipBulkDeleteConfirmation: false,
  skipBoardDeleteConfirmation: false,
  skipExternalLinkConfirmation: false,
  convertItemPrices: true,
  conversionDefaultVersion: 1,
  sizePreferences: {},
};

const blankDraft = {
  title: '',
  brand: '',
  sourceUrl: '',
  imageUrl: '',
  price: '',
  currency: 'USD',
  color: '',
  size: '',
  availability: '' as Availability,
  notes: '',
};

// A full or blocked browser store must never take the whole screen down.
const readStored = (key: string): string | null => { try { return window.localStorage.getItem(key); } catch { return null; } };
const writeStored = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* The board's own save message covers this. */ } };

let failedBoardRecovery = false;
const loadBoard = (savedTemplates: CanvasTemplate[], boardKey: string): Board => {
  failedBoardRecovery = false;
  // Retain retired storage keys as recovery evidence; migration must not destroy them.
  const saved = readStored(boardKey);
  if (!saved) return emptyBoard;
  // Only for boards made before accounts. An account's canvas has its earlier copies online.
  try { if (boardKey === storageKey && !window.localStorage.getItem(storageKey + ':v54-backup')) window.localStorage.setItem(storageKey + ':v54-backup', saved); } catch { /* Existing saved state is left intact. */ }

  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed.items) && Array.isArray(parsed.outfits)) {
      const legacyWidth = Math.max(DEFAULT_CANVAS_SIZE.width, ...parsed.items.map((item: Item) => Math.max(0, item.x) + cardWidth * itemScale(item) + 360), ...(parsed.sections ?? []).map((section: CanvasSection) => section.x + section.width), ...parsed.outfits.map((outfit: Outfit) => (outfit.customLeft ?? 0) + (outfit.customWidth ?? 720) + 360));
      const legacyHeight = Math.max(DEFAULT_CANVAS_SIZE.height, ...parsed.items.map((item: Item) => Math.max(0, item.y) + cardHeight * itemScale(item) + 320), ...(parsed.sections ?? []).map((section: CanvasSection) => section.y + section.height), ...parsed.outfits.map((outfit: Outfit) => (outfit.customTop ?? 0) + (outfit.customHeight ?? 640) + 320));
      return normalizeLayeredTemplates({
      ...parsed,
      canvasSize: { ...(parsed.canvasSize?.x ? { x: parsed.canvasSize.x } : {}), ...(parsed.canvasSize?.y ? { y: parsed.canvasSize.y } : {}), width: Math.max(parsed.canvasSize?.width ?? DEFAULT_CANVAS_SIZE.width, legacyWidth - 360), height: Math.max(parsed.canvasSize?.height ?? DEFAULT_CANVAS_SIZE.height, legacyHeight - 320) },
      items: parsed.items.map((item: Item) => ({
        ...item,
        locked: item.locked ?? false,
        isLoading: false,
        title: !item.titleManual && /^(?:www\d*|shop|store|m|mobile) product$/i.test(item.title)
          ? (retailerFromProductUrl(item.sourceUrl) ? `${retailerFromProductUrl(item.sourceUrl)} product` : 'Product') : item.title,
        brand: normalizeBrandDisplay(item.brand),
        retailer: normalizeRetailerDisplay(/^(?:www\d*|shop|store|m|mobile)$/i.test(item.retailer ?? '')
          ? retailerFromProductUrl(item.sourceUrl) : item.retailer),
      })),
      outfits: parsed.outfits.map((outfit: Outfit) => {
        const referenceTemplate = outfit.presentation?.backgroundImage && savedTemplates.find((template) => template.preview.imageUrl === outfit.presentation?.backgroundImage);
        const source = referenceTemplate ? referenceTemplate.boards[0] : undefined;
        if (!source || source.presentation.backgroundImage === outfit.presentation?.backgroundImage) return outfit.presentation?.visualTemplate
          ? { ...outfit, elements: (outfit.elements ?? []).map((element) => ({ ...element, locked: element.locked ?? true })) }
          : outfit;
        const elements: BoardElement[] = source.children.filter((child) => child.kind === 'text').map((child) => ({
          id: crypto.randomUUID(), type: 'text', x: child.x, y: child.y, width: child.width, height: child.height,
          content: child.content, textPreset: child.textPreset, textSize: child.textSize, textAlign: child.textAlign, color: child.color,
          fontFamily: child.fontFamily, fontSize: child.fontSize, fontWeight: child.fontWeight, fontStyle: child.fontStyle,
          letterSpacing: child.letterSpacing, lineHeight: child.lineHeight, locked: true,
        }));
        return { ...outfit, presentation: structuredClone(source.presentation), styleOverrides: source.styleOverrides ? structuredClone(source.styleOverrides) : outfit.styleOverrides, elements };
      }),
    });
    }
  } catch {
    // Recovery is explicit: keep original bytes and disable automatic writes.
    failedBoardRecovery = true;
  }

  failedBoardRecovery = true;
  return emptyBoard;
};

const loadSharedCollections = (): Record<string, SharedCollection<Board>> => {
  try {
    const saved = readStored(sharedCollectionsKey);
    if (!saved) return {};
    const parsed = JSON.parse(saved);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const loadSavedCollectionReferences = (): SavedCollectionReference[] => {
  try {
    const saved = window.localStorage.getItem(savedCollectionsKey);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const localOwnerId = (): string => {
  const existing = readStored(visitorIdKey);
  if (existing) return existing;
  const id = crypto.randomUUID();
  writeStored(visitorIdKey, id);
  return id;
};

const sharedCollectionFromLocation = (): SharedCollection<Board> | null => {
  const id = new URLSearchParams(window.location.search).get('collection');
  return id ? loadSharedCollections()[id] ?? null : null;
};

const mergeSavedUserSettings = (saved: string): UserSettings => {
  const preferences = JSON.parse(saved);
  return { ...defaultSettings, ...preferences, ...(preferences.conversionDefaultVersion === 1 ? {} : { convertItemPrices: true, conversionDefaultVersion: 1 }) };
};

const loadUserSettings = (): UserSettings => {
  const saved = readStored(userSettingsKey);
  // New visitors start in their own country's currency. A saved choice is never replaced.
  if (!saved) return { ...defaultSettings, preferredCurrency: homeCurrency(navigator.languages) };
  try {
    const loaded = mergeSavedUserSettings(saved);
    if (loaded.sizePreferences && Object.keys(loaded.sizePreferences).length) return loaded;
    const legacySystem: SizeSystem = loaded.sizeRegion === 'UK' ? 'UK' : loaded.sizeRegion === 'EU' ? 'EU' : loaded.sizeRegion === 'AU' ? 'AU' : 'US/CA';
    return {
      ...loaded,
      sizePreferences: {
        generalClothing: loaded.preferredSize ? { system: legacySystem, value: loaded.preferredSize } : undefined,
        tops: loaded.topSize ? { system: legacySystem, value: loaded.topSize } : undefined,
        bottoms: loaded.bottomSize ? { system: legacySystem, value: loaded.bottomSize } : undefined,
        dresses: loaded.dressSize ? { system: legacySystem, value: loaded.dressSize } : undefined,
        shoes: loaded.shoeSize ? { system: legacySystem, value: loaded.shoeSize } : undefined,
      },
    };
  } catch {
    return defaultSettings;
  }
};

const loadImportQuota = (): ImportQuotaState => {
  try {
    const saved = window.localStorage.getItem(importQuotaKey);
    return saved ? normalizeQuotaState({ ...freshQuotaState(), ...JSON.parse(saved) }) : freshQuotaState();
  } catch { return freshQuotaState(); }
};

const loadExchangeRateCache = (): Record<string, number> => {
  try {
    const saved = window.localStorage.getItem(exchangeRateCacheKey);
    if (!saved) return {};
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return {};
    if (!('savedAt' in parsed) || typeof parsed.savedAt !== 'number') return {};
    // Keep the last valid rates even when stale. Age controls refresh behavior, not usability.
    if (!('rates' in parsed) || !parsed.rates || typeof parsed.rates !== 'object') return {};
    const rates = Object.fromEntries(Object.entries(parsed.rates).filter(([, value]) => typeof value === 'number' && Number.isFinite(value) && value > 0));
    return rates.USD ? rates : {};
  } catch {
    return {};
  }
};

const itemMoney = (price: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'code' }).format(price);

const priceBand = (value: number | null, currency = 'USD', preferredCurrency = 'USD', isLoading = false): string => {
  if (value === null) return isLoading ? 'Still looking…' : 'Price unavailable';
  if (value === 0) return formatCurrency(0, currency, preferredCurrency);
  const lower = Math.max(1, Math.floor((value * 0.82) / 5) * 5);
  const upper = Math.ceil((value * 1.18) / 5) * 5;
  const lowerFmt = formatCurrency(lower, currency, preferredCurrency);
  const upperFmt = formatCurrency(upper, currency, preferredCurrency);
  return `${lowerFmt}–${upperFmt}`;
};

const itemPriceLabel = (item: Item, preferredCurrency: string, convertItemPrices = false, rates?: Record<string, number>): string => {
  if (!hasValidProductPrice(item.price, item.currency)) return item.isLoading ? 'Still looking…' : 'Price unavailable';
  const itemCurrency = item.currency || preferredCurrency;
  if (convertItemPrices && itemCurrency !== preferredCurrency) {
    const rate = priceRate(item, preferredCurrency, rates);
    const convertedPrice = item.price * rate;
    if (!Number.isFinite(convertedPrice)) return formatCurrency(item.price, itemCurrency, preferredCurrency) + ' (original)';
    if (item.priceEstimated && Number.isFinite(item.estimateLow) && Number.isFinite(item.estimateHigh)) {
      const convertedLow = item.estimateLow! * rate;
      const convertedHigh = item.estimateHigh! * rate;
      if (![convertedLow, convertedHigh].every(Number.isFinite)) return `Est. ${formatCurrency(convertedPrice, preferredCurrency, preferredCurrency)}`;
      return `Est. ${formatCurrency(convertedLow, preferredCurrency, preferredCurrency)}–${formatCurrency(convertedHigh, preferredCurrency, preferredCurrency)}`;
    }
    return `Est. ${formatCurrency(convertedPrice, preferredCurrency, preferredCurrency)}`;
  }
  if (item.priceEstimated && Number.isFinite(item.estimateLow) && Number.isFinite(item.estimateHigh)) {
    return `Est. ${formatCurrency(item.estimateLow!, itemCurrency, itemCurrency)}–${formatCurrency(item.estimateHigh!, itemCurrency, itemCurrency)}`;
  }
  return item.priceEstimated
    ? `Est. ${/reference/i.test(item.priceReference ?? '') ? formatCurrency(item.price, itemCurrency, itemCurrency) : priceBand(item.price, itemCurrency, itemCurrency)}`
    : formatCurrency(item.price, itemCurrency, itemCurrency);
};

const priceSummary = (items: Item[], preferredCurrency: string, rates?: Record<string, number>) => {
  const unique = new Map<string, Item>();
  // The same product twice is counted once, but two shades or sizes from one page are two products.
  productItems(items).forEach((item) => unique.set(item.sourceUrl.trim() ? `${item.sourceUrl.trim().toLowerCase()}|${item.color ?? ''}|${item.size ?? ''}` : `item:${item.id}`, item));
  const summary = summarizeProductCosts([...unique.values()], preferredCurrency, rates);
  const formatted = (amount: number, code: string) => moneyWithCode(formatCurrency(amount, code, code), code);
  const segments = [
    ...(summary.convertedCount || !summary.missing && !summary.conversionMissing ? [formatted(summary.amount, preferredCurrency)] : []),
    ...Object.entries(summary.nativeSubtotals).map(([code, amount]) => formatted(amount, code)),
  ];
  return { ...summary, value: segments.length ? `${summary.estimated ? 'Est. ' : ''}${segments.join(' + ')}` : noPrice };
};

const spentSummary = (items: Item[], preferredCurrency: string, rates?: Record<string, number>) => priceSummary(
  items.filter((item) => item.bought).map((item) => Number.isFinite(item.purchasePrice)
    ? { ...item, price: item.purchasePrice!, priceEstimated: false, estimateLow: undefined, estimateHigh: undefined }
    : item),
  preferredCurrency,
  rates,
);

const trackerAmount = (summary: ReturnType<typeof priceSummary>, _currency: string) => summary.value;

const visualMatchPrice = (match: VisualMatch, preferredCurrency: string): string => {
  if (match.priceStatus === 'checking') return 'Checking price…';
  const value = Number.parseFloat(match.price.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(value)) return 'Price unavailable';
  return match.priceEstimated
    ? priceBand(value, match.currency || preferredCurrency, preferredCurrency)
    : formatCurrency(value, match.currency || preferredCurrency, preferredCurrency);
};

const availabilityFrom = (value: string | undefined, fallback: Availability = '', stockCount?: string): Availability => {
  const count = stockCount?.trim() ? Number(stockCount) : NaN;
  if (Number.isFinite(count)) {
    if (count <= 0) return 'Out of stock';
    if (count <= 3) return 'Low in stock';
    if (count >= 10) return 'Plenty in stock';
    return 'Normal availability';
  }
  const normalized = value?.toLowerCase().replaceAll(/[^a-z]/g, '') ?? '';
  if (normalized.includes('outofstock') || normalized.includes('soldout') || normalized.includes('discontinued')) return 'Out of stock';
  if (normalized.includes('instock')) return 'Normal availability';
  if (normalized.includes('lowstock') || normalized.includes('limitedavailability') || normalized.includes('fewleft')) return 'Low in stock';
  if (normalized.includes('plenty') || normalized.includes('highstock')) return 'Plenty in stock';
  return fallback;
};

const visibleAvailability = (item: Item): string => {
  if (item.unsure || !item.availabilityVerified) return '';
  if (item.availability === 'Out of stock') return 'Sold out';
  if (item.availability === 'Low in stock') return 'Low stock';
  if (item.availability === 'Normal availability' || item.availability === 'Plenty in stock') return 'In stock';
  return '';
};

const isSizedProduct = (item: Item): boolean => /\b(top|shirt|blouse|crop|bra|sweater|cardigan|jacket|coat|dress|jumpsuit|romper|gown|skirt|short|pant|trouser|jean|legging|bottom|shoe|sneaker|boot|heel|sandal|loafer|flat|activewear)\b/i.test(`${item.title} ${item.notes}`) || item.sizeOptions.length > 1;

const estimatedPiecePrice = (label: string): number => {
  const value = label.toLowerCase();
  if (/(shoe|boot|sneaker|heel)/.test(value)) return 110;
  if (/(bag|purse|handbag)/.test(value)) return 95;
  if (/(jewell|earring|necklace|watch|accessor)/.test(value)) return 35;
  if (/(coat|jacket|outerwear)/.test(value)) return 135;
  if (/dress/.test(value)) return 95;
  if (/(skirt|pant|trouser|short|bottom)/.test(value)) return 65;
  return 55;
};

const brandPriceEstimate = (title: string, brand: string, sourceUrl: string): number | null => {
  const identity = `${brand} ${sourceUrl}`.toLowerCase();
  const item = title.toLowerCase();
  if (identity.includes('reformation') || identity.includes('thereformation')) {
    if (/dress|gown|jumpsuit/.test(item)) return 248;
    if (/jacket|coat|outerwear/.test(item)) return 278;
    if (/jean|pant|trouser|skirt/.test(item)) return 178;
    if (/top|blouse|shirt|sweater|cardigan/.test(item)) return 128;
    return 178;
  }
  if (identity.includes('aritzia')) {
    if (/skirt/.test(item)) return 128;
    if (/dress|gown|jumpsuit/.test(item)) return 198;
    if (/jacket|coat|outerwear/.test(item)) return 248;
    if (/pant|trouser|jean/.test(item)) return 148;
    if (/top|blouse|shirt|sweater|cardigan/.test(item)) return 98;
    return 128;
  }
  return null;
};

const normaliseProductUrl = (value: string): string => {
  const text = value.trim().replace(/^[[(<{]+/, '').replace(/[\])}>.,;]+$/, '');
  const candidate = /^https?:\/\//i.test(text) ? text : /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/?#].*)?$/i.test(text) ? `https://${text}` : '';
  try { const parsed = new URL(candidate); return ['http:', 'https:'].includes(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password ? candidate : ''; } catch { return ''; }
};

const pastedUrls = (value: string): string[] => {
  const candidates = value.match(/https?:\/\/[^\s<>"']+|(?:www\.)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/[^\s<>"']*)?/gi) ?? [];
  return [...new Set(candidates.map(normaliseProductUrl).filter(Boolean))];
};

const sourceBrand = (url: string): string => {
  return retailerFromProductUrl(url);
};
const fallbackProductTitle = (retailer: string): string => retailer ? `${retailer} product` : 'Product';
const cardProductTitle = (item: Item): string => {
  if (item.titleManual) return item.title;
  const opaque = !item.imageUrl && !item.fieldConfidence?.title && (/^(?:[a-z]*\d[\da-z]*|[a-z\d]{7,})$/i.test(item.title || '') || /^(?:www\d*|shop|store|m|mobile) product$/i.test(item.title || ''));
  if (item.title && !opaque && !/^(?:access denied|just a moment|forbidden|loading)$/i.test(item.title)) return item.title;
  const retailer = /^(?:www\d*|shop|store|m|mobile)$/i.test(item.retailer ?? '')
    ? sourceBrand(item.sourceUrl) : normalizeRetailerDisplay(item.retailer || sourceBrand(item.sourceUrl));
  return fallbackProductTitle(retailer);
};

const productLink = (value: string): string => normaliseProductUrl(value);
const floatingPosition = (x: number, y: number, width: number, height: number) => {
  const v = window.visualViewport;
  const l = v?.offsetLeft ?? 0, t = v?.offsetTop ?? 0;
  const w = v?.width ?? window.innerWidth, h = v?.height ?? window.innerHeight;
  const availableWidth = Math.max(0, w - 24), availableHeight = Math.max(0, h - 24);
  const left=Math.max(l+12,Math.min(x,l+w-Math.min(width,availableWidth)-12));
  const top=Math.max(t+12,Math.min(y,t+h-Math.min(height,availableHeight)-12));
  return {left,top,maxWidth:Math.max(0,l+w-left-12),maxHeight:Math.max(0,t+h-top-12)};
};
const isDirectImageUrl = (value: string): boolean => /\.(?:png|jpe?g|webp|gif|avif|svg)(?:[?#]|$)/i.test(value);
const displayedImage = (value: string): string => /^https?:\/\//i.test(value) ? `/api/image-proxy?url=${encodeURIComponent(value)}` : value;
const productPlaceholder = (title: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="360" viewBox="0 0 320 360"><rect width="320" height="360" fill="#f5f0e9"/><rect x="20" y="20" width="280" height="320" rx="14" fill="#fffaf4" stroke="#ddd2c5"/><path d="M104 112h112v96H104zM106 196l32-34 26 26 20-20 30 32" stroke="#b4a38f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="185" cy="140" r="9" fill="#b4a38f"/><text x="160" y="258" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-size="16" fill="#766b5e">Preview unavailable</text><text x="160" y="285" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-size="12" fill="#9a8e80">Open the product link to see it</text></svg>`)}`;

const boardBackgroundStyle = (outfit: Outfit): React.CSSProperties => {
  const presentation = outfit.presentation;
  return {
    backgroundColor: presentation?.customBackgroundColor || undefined,
    backgroundImage: presentation?.backgroundImage ? `url(${presentation.backgroundImage})` : undefined,
    backgroundSize: presentation?.backgroundImageFit ?? 'cover',
    backgroundPosition: presentation?.backgroundImagePosition ?? 'center',
    backgroundRepeat: presentation?.backgroundImageFit === 'contain' ? 'no-repeat' : undefined,
  };
};
const sectionTintColors: Record<SectionStyle, string> = {
  paper: 'var(--color-surface-muted)', sage: 'var(--color-sage)', blush: 'var(--color-blush)',
  cream: 'var(--color-cream)', outline: 'var(--color-border-strong)',
};

const alternativeSearches = (item: Item, preferredCurrency: string) => {
  const identity = `${item.title} ${item.notes} ${item.sourceUrl}`.toLowerCase();
  const category = /\b(perfume|fragrance|cologne|parfum|eau de|body mist|scent)\b/.test(identity) ? 'fragrance'
    : /\b(shampoo|conditioner|haircare|hair care|hair mask|hair oil|scalp|leave-in|curl cream|hair spray)\b/.test(identity) ? 'haircare'
      : /\b(skincare|skin care|serum|cleanser|moisturiz\w*|sunscreen|spf|retinol|toner|face cream|acne|exfoliat\w*|hyaluronic|niacinamide|salicylic|peptide)\b/.test(identity) ? 'skincare'
        : /\b(makeup|cosmetic|lipstick|lip gloss|lip oil|foundation|concealer|blush|mascara|eyeshadow|eyeliner|highlighter|primer|bronzer|palette|brow|lashes)\b/.test(identity) ? 'makeup'
          : /sephora\.|shoppersdrugmart\.|ulta\.|lookfantastic\.|beauty|cosmetics/.test(identity) ? 'beauty'
            : /\b(dress|skirt|jeans|pants|trousers|shirt|blouse|jacket|coat|cardigan|sneakers|boots|handbag|tote|earrings|necklace)\b|aritzia\.|zara\.|nordstrom\.|reformation\./.test(identity) ? 'fashion'
              : 'general';
  const productName = [item.brand, item.title].filter(Boolean).join(' ').trim();
  const query = encodeURIComponent(productName);
  if (category === 'fashion') return {
    category,
    links: [
      { name: 'Depop', url: `https://www.depop.com/search/?q=${query}` },
      { name: 'eBay', url: `https://www.ebay.com/sch/i.html?_nkw=${query}` },
      { name: 'Poshmark', url: `https://poshmark.com/search?query=${query}&type=listings` },
    ],
  };
  if (category === 'general') return {
    category,
    links: [
      { name: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${productName} alternatives`)}` },
      { name: 'Product search', url: `https://www.google.com/search?q=${encodeURIComponent(`${productName} similar products`)}` },
    ],
  };

  const isCanadian = item.currency === 'CAD' || preferredCurrency === 'CAD';
  const sephoraUrl = isCanadian ? 'https://www.sephora.com/ca/en/search?keyword=' : 'https://www.sephora.com/search?keyword=';
  const retailers = category === 'haircare' ? [
    { name: 'Sephora', url: `${sephoraUrl}${query}` },
    { name: 'LOOKFANTASTIC', url: `https://www.lookfantastic.com/search/?q=${query}` },
    { name: 'Ulta Beauty', url: `https://www.ulta.com/search?search=${query}` },
  ] : category === 'skincare' ? [
    { name: 'Sephora', url: `${sephoraUrl}${query}` },
    { name: 'Shoppers Drug Mart', url: `https://www.shoppersdrugmart.ca/search?query=${query}` },
    { name: 'LOOKFANTASTIC', url: `https://www.lookfantastic.com/search/?q=${query}` },
  ] : [
    { name: 'Sephora', url: `${sephoraUrl}${query}` },
    { name: 'Shoppers Drug Mart', url: `https://www.shoppersdrugmart.ca/search?query=${query}` },
    { name: 'Ulta Beauty', url: `https://www.ulta.com/search?search=${query}` },
  ];
  return {
    category,
    links: [...retailers, { name: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${productName} ${category} alternatives`)}` }],
  };
};


const itemScale = (item: Item) => Math.min(8, Math.max(Number.EPSILON, Number.isFinite(item.scale) ? item.scale! : 1));
const itemCardWidth = (item: Item, outfit?: Outfit) => {
  if (item.cardSize) return item.cardSize.width;
  if (item.templateCardSize) return item.templateCardSize.width;
  const preset = resolveItemPresentation(outfit?.presentation, item.presentation).preset;
  if (outfit?.presentation?.templateId === 'moodboard') return 276;
  if (outfit?.presentation?.templateId === 'reveal') return 230;
  if (preset === 'compact') return 190;
  if (outfit?.presentation?.templateId === 'clothing' || outfit?.presentation?.templateId === 'capsule') return 252;
  if (preset === 'editorial') return 236;
  return cardWidth;
};
const itemArtworkHeight = (item: Item, outfit?: Outfit) => {
  if (item.cardSize) return item.cardSize.imageHeight;
  if (item.templateCardSize) return item.templateCardSize.imageHeight;
  const preset = resolveItemPresentation(outfit?.presentation, item.presentation).preset;
  if (outfit?.presentation?.templateId === 'moodboard') return 330;
  if (outfit?.presentation?.templateId === 'reveal') return 290;
  if (outfit?.presentation?.templateId === 'beauty') return 225;
  if (outfit?.presentation?.templateId === 'skincare') return 205;
  if (outfit?.presentation?.templateId === 'wishlist') return 165;
  if (preset === 'compact') return 176;
  if (outfit?.presentation?.templateId === 'clothing' || outfit?.presentation?.templateId === 'capsule') return 316;
  if (preset === 'editorial') return 272;
  return 244;
};
const itemHeight = (item: Item, heights: LayoutSizes, outfit?: Outfit) => item.cardSize?.height !== undefined ? item.cardSize.height * itemScale(item) : heights[`item:${item.id}`] ?? Math.max(48, itemArtworkHeight(item, outfit) * itemScale(item) + 120);

const getOutfitBounds = (outfit: Outfit, items: Item[], heights: LayoutSizes = {}) => {
  const members = items.filter((item) => outfit.itemIds.includes(item.id));
  if (outfit.customLeft !== undefined && outfit.customTop !== undefined && (outfit.presentation?.layeredTemplate || (outfit.customWidth !== undefined && outfit.customHeight !== undefined))) {
    return { left: outfit.customLeft, top: outfit.customTop, width: outfit.customWidth ?? 735, height: outfit.customHeight ?? 920, members };
  }
  const elementWidth = Math.max(0, ...(outfit.elements ?? []).map((element) => element.x + element.width + 28));
  const elementHeight = Math.max(0, ...(outfit.elements ?? []).map((element) => element.y + element.height + 48));
  if (!members.length) return outfit.customLeft === undefined || outfit.customTop === undefined ? null : {
    left: outfit.customLeft, top: outfit.customTop, width: Math.max(outfit.customWidth ?? 600, elementWidth),
    height: Math.max(outfit.customHeight ?? 460, elementHeight), members,
  };
  const left = Math.min(Math.min(...members.map((item) => item.x)) - 28, outfit.customLeft ?? Infinity);
  const headerSpace = Math.max(92, (heights[`header:${outfit.id}`] ?? 68) + 32);
  const top = Math.min(Math.min(...members.map((item) => item.y)) - headerSpace, outfit.customTop ?? Infinity);
  const right = Math.max(...members.map((item) => item.x + itemCardWidth(item, outfit) * itemScale(item))) + 28;
  const bottom = Math.max(...members.map((item) => item.y + itemHeight(item, heights, outfit))) + 32;
  const computedWidth = right - left;
  const computedHeight = bottom - top;
  return {
    left,
    top,
    width: Math.max(300, computedWidth, elementWidth, outfit.customWidth ?? 0),
    height: Math.max(computedHeight, elementHeight, outfit.customHeight ?? 0),
    members,
  };
};

function publicSnapshot(board:Board,p:SharePrivacy,heights:LayoutSizes={},currency='USD',convert=false,rates?:Record<string,number>):PublicShareSnapshot {
  board=fromPageCorner(board);
  const parents=new Map(board.outfits.flatMap(o=>o.itemIds.map(id=>[id,o] as const)));
  return sanitizeShareSnapshot({version:1,title:p.title,owner:p.owner,page:board.canvasSize??DEFAULT_CANVAS_SIZE,allowCopy:p.allowCopy,
    ...(p.total?{total:priceSummary(board.items,currency,rates).value}:{}),
    boards:board.outfits.flatMap(o=>{const b=getOutfitBounds(o,board.items,heights);if(!b)return [];const style=resolveBoardStyle(o.presentation,o.styleOverrides);return [{id:o.id,name:o.name,rect:{x:b.left,y:b.top,width:b.width,height:b.height},color:style.backgroundColor??o.presentation?.customBackgroundColor??({paper:'#f8f5ef',white:'#ffffff',blush:'#f5e3e4',cream:'#fff2db',grey:'#eeefed',charcoal:'#383838',sage:'#dce5d8',blue:'#dceaf4',lavender:'#eae3f4',yellow:'#fff5cc'}[o.presentation?.backgroundPreset??'paper']),border:style.borderColor??o.color,backgroundImage:o.presentation?.backgroundImage,...(visibility(p.allBoardPrices,p.boardPrices,o.id)?{total:priceSummary(b.members,currency,rates).value}:{}),elements:(o.elements??[]).map(e=>({id:e.id,type:e.type,rect:{x:e.x,y:e.y,width:e.width,height:e.height},rotation:e.rotation,z:e.zIndex,content:e.content,imageUrl:e.imageUrl,color:e.color,fill:e.textFrameFill,fontSize:e.fontSize??20*(e.textScale??1),fontWeight:e.fontWeight,align:e.textAlign,shape:e.shape}))}];}),
    items:board.items.map(i=>{const o=parents.get(i.id),style=resolveItemPresentation(o?.presentation,i.presentation),scale=itemScale(i),showName=visibility(p.allNames,p.itemNames,i.id),showPrice=visibility(p.allItemPrices,p.itemPrices,i.id);return {id:i.id,parentId:o?.id,rect:{x:i.x,y:i.y,width:itemCardWidth(i,o)*scale,height:itemHeight(i,heights,o)},artHeight:itemArtworkHeight(i,o)*scale,imageUrl:i.imageUrl,link:productLink(i.sourceUrl),...(showName?{name:cardProductTitle(i),...(style.showBrand&&i.brand&&!i.placeholder?{brand:i.brand}:{})}:{}),...(showPrice&&!i.placeholder?{priceLabel:itemPriceLabel(i,currency,convert,rates),...(!i.priceEstimated&&hasValidProductPrice(i.price,i.currency)?{price:i.price,currency:i.currency}:{})}:{}),...(p.bought&&i.bought?{bought:true}:{}),placeholder:Boolean(i.placeholder),fit:style.imageFit,shape:style.shape,textColor:style.textColor};}),
    sections:(board.sections??[]).map(s=>({id:s.id,title:s.title,rect:{x:s.x,y:s.y,width:s.width,height:s.height}}))});
}

export const legacyPublicSnapshot=(id:string):PublicShareSnapshot|null=>{const old=loadSharedCollections()[id];return old?publicSnapshot(old.canvas,defaultSharePrivacy(old.title)):null;};

function appendPublicCopy(current:Board,snapshot:PublicShareSnapshot):Board|null {
  if(!snapshot.allowCopy||current.locked)return null;
  // More than an account can hold would never be saved.
  if(current.items.length+snapshot.items.length>500||current.outfits.length+snapshot.boards.length>100)return null;
  const group=union([...snapshot.boards.map(b=>b.rect),...snapshot.items.map(i=>i.rect),...snapshot.sections.map(s=>s.rect)]);if(!group)return null;
  const occupied=[...current.items.map(i=>({x:i.x,y:i.y,width:itemCardWidth(i,current.outfits.find(o=>o.itemIds.includes(i.id)))*itemScale(i),height:itemHeight(i,{},current.outfits.find(o=>o.itemIds.includes(i.id)))})),...current.outfits.flatMap(o=>{const b=getOutfitBounds(o,current.items);return b?[{x:b.left,y:b.top,width:b.width,height:b.height}]:[];}),...(current.sections??[])];
  let page={x:0,y:0,...(current.canvasSize??DEFAULT_CANVAS_SIZE)};let position=findOpenPlacement({x:24,y:24},group,page,occupied,24);
  if(!position){page={x:0,y:0,...MAX_CANVAS_SIZE};position=findOpenPlacement({x:24,y:24},group,page,occupied,24);}if(!position)return null;
  const dx=position.x-group.x,dy=position.y-group.y;const ids=new Map(snapshot.items.map(i=>[i.id,crypto.randomUUID()]));
  const items:Item[]=snapshot.items.map(i=>({id:ids.get(i.id)!,title:i.name??'Product',brand:i.brand??'',sourceUrl:i.link??'',imageUrl:i.imageUrl??'',price:i.price??null,currency:i.currency??'',color:'',size:'',colorOptions:[],sizeOptions:[],availability:'',notes:'',unsure:false,x:i.rect.x+dx,y:i.rect.y+dy,createdAt:new Date().toISOString(),cardSize:{width:i.rect.width,height:i.rect.height,imageHeight:i.artHeight},scale:1,locked:false,bought:false,presentation:{showName:Boolean(i.name),showPrice:i.price!==undefined,imageFit:i.fit},...(i.placeholder?{placeholder:{label:i.name??'Add product'}}:{})}));
  const outfits:Outfit[]=snapshot.boards.map(b=>({id:crypto.randomUUID(),name:b.name,itemIds:snapshot.items.filter(i=>i.parentId===b.id).map(i=>ids.get(i.id)!),budget:null,customLeft:b.rect.x+dx,customTop:b.rect.y+dy,customWidth:b.rect.width,customHeight:b.rect.height,preserveWhenEmpty:true,styleOverrides:{backgroundColor:b.color,borderColor:b.border},presentation:{backgroundImage:b.backgroundImage,layoutPreset:'freeform'},...(snapshot.owner!=='Someone'?{copiedFrom:snapshot.owner}:{}),elements:b.elements.map(e=>({id:crypto.randomUUID(),type:e.type as BoardElement['type'],x:e.rect.x,y:e.rect.y,width:e.rect.width,height:e.rect.height,rotation:e.rotation,zIndex:e.z,content:e.content,imageUrl:e.imageUrl,color:e.color,textFrameFill:e.fill,fontSize:e.fontSize,fontWeight:e.fontWeight,textAlign:e.align,shape:e.shape as BoardElement['shape'],locked:false}))}));
  const sections:CanvasSection[]=snapshot.sections.map(s=>({id:crypto.randomUUID(),title:s.title,x:s.rect.x+dx,y:s.rect.y+dy,width:s.rect.width,height:s.rect.height,style:'outline',boardIds:outfits.filter((_,index)=>contains(s.rect,snapshot.boards[index].rect)).map(b=>b.id),itemIds:snapshot.items.filter(i=>!i.parentId&&contains(s.rect,i.rect)).map(i=>ids.get(i.id)!)}));
  return {...current,items:[...current.items,...items],outfits:[...current.outfits,...outfits],sections:[...(current.sections??[]),...sections],canvasSize:growPage(current.canvasSize??DEFAULT_CANVAS_SIZE,{...group,...position},MAX_CANVAS_SIZE)};
}

const positionForBoardItem = (outfit: Outfit, items: Item[], incoming: Item, heights: LayoutSizes): PointerPosition => {
  const members = items.filter((item) => outfit.itemIds.includes(item.id));
  const bounds = getOutfitBounds(outfit, items, heights);
  if (!bounds) return { x: incoming.x, y: incoming.y };
  const baseX = bounds.left + 34;
  const baseY = bounds.top + Math.max(126, (heights[`header:${outfit.id}`] ?? 70) + 56);
  if (!members.length) return { x: baseX, y: baseY };
  const layout = outfit.presentation?.layoutPreset ?? 'freeform';
  const width = Math.max(itemCardWidth(incoming, outfit), ...members.map((item) => itemCardWidth(item, outfit) * itemScale(item)));
  const gapX = width + (layout === 'editorial' || layout === 'capsule' ? 44 : 26);
  const gapY = Math.max(itemHeight(incoming, heights, outfit), ...members.map((item) => itemHeight(item, heights, outfit))) + 54;
  if (layout === 'category-rows' || layout === 'capsule') {
    const sameCategory = members.filter((item) => productCategory(item.title) === productCategory(incoming.title));
    if (!sameCategory.length) return { x: baseX, y: Math.max(...members.map((item) => item.y + itemHeight(item, heights, outfit))) + 60 };
    const last = sameCategory[sameCategory.length - 1];
    const column = Math.round((last.x - baseX) / gapX);
    if (column < 2) return { x: last.x + gapX, y: last.y };
    return { x: baseX, y: Math.max(...members.map((item) => item.y + itemHeight(item, heights, outfit))) + 60 };
  }
  const columns = layout === 'editorial' ? 2 : 3;
  for (let slot = members.length; slot < members.length + 100; slot += 1) {
    const x = baseX + slot % columns * gapX + (layout === 'editorial' && slot % 2 ? 28 : 0);
    const y = baseY + Math.floor(slot / columns) * gapY;
    const collides = members.some((item) => x < item.x + itemCardWidth(item, outfit) * itemScale(item) + 12
      && x + itemCardWidth(incoming, outfit) > item.x - 12
      && y < item.y + itemHeight(item, heights, outfit) + 12
      && y + itemHeight(incoming, heights, outfit) > item.y - 12);
    if (!collides) return { x, y };
  }
  return { x: baseX, y: Math.max(...members.map((item) => item.y + itemHeight(item, heights, outfit))) + 60 };
};

const TemplatePicker = lazy(() => import('./TemplatePicker').then(module => ({ default: module.TemplatePicker })));

// What the account part of Cura plugs into the canvas. Without it the canvas works on its own.
export type AccountSlots = {
  boardKey: string;
  readOnly: boolean;
  menu: ReactNode;
  button: ReactNode;
  notes: ReactNode;
  // Turned off just before another canvas takes over, so a late save cannot land in the wrong one.
  session: { open: boolean; flush: () => void; /** What is on screen in this tab, which another tab may have saved over. */ read?: () => Board };
  onSaved: (board: Board, edited: boolean) => void;
  onSignIn: () => void;
  // Proves who is asking, so the server counts imports for the right account.
  authHeader: () => Promise<Record<string, string>>;
  onForgetLink: (id: string) => void;
};

export const App = ({ savedTemplates, account }: { savedTemplates: CanvasTemplate[]; account?: AccountSlots }) => {
  const boardKey = account?.boardKey ?? storageKey;
  const accountRef = useRef(account); accountRef.current = account;
  const [initialBoards] = useState(() => { const creator = loadBoard(savedTemplates, boardKey); return { creator, visitor: visitorBoardSnapshot(creator) }; });
  const devToolsEnabled = import.meta.env.VITE_CURA_ROLE_PREVIEW === 'true';
  // Someone whose guest week is over still sees their own boards exactly as they left them; they just cannot change them.
  const initialRole = devToolsEnabled || account?.readOnly ? 'visitor' : 'creator';
  const [history, dispatchHistory] = useReducer(changeHistory, account?.readOnly && !devToolsEnabled ? initialBoards.creator : initialBoards[initialRole], initialHistory);
  // `board` is what is on screen. What is saved, shared and undone is always `history.board`.
  const board = useMemo(() => showBoard(history.board, history.arranged), [history.board, history.arranged]);
  const historyGroup = useRef(0);
  const commitBoard = (value: Board) => dispatchHistory({ type: 'reset', board: value });
  const [devView, setDevView] = useState<'creator' | 'visitor' | 'customizing'>(initialRole);
  const devViewRef = useRef<'creator' | 'visitor' | 'customizing'>(initialRole);
  const creatorBoardRef = useRef<Board | null>(structuredClone(initialBoards.creator));
  const visitorSnapshotRef = useRef<Board | null>(structuredClone(initialBoards.visitor));
  const setBoard = (update: React.SetStateAction<Board>) => {
    if (devViewRef.current !== 'visitor') dispatchHistory({ type: 'edit', update: current => {
      const next = respectCanvasLocks(current, typeof update === 'function' ? update(current) : update);
      if (!addsPastBoardLimit(current, next)) return next;
      queueMicrotask(showBoardFull);
      return current;
    }, group: historyGroup.current, unitsOf: canvasUnits, finish: growToHold });
  };
  const setBoardSystem = (update: (b:Board)=>Board, auto = false) => { if (devViewRef.current !== 'visitor') dispatchHistory({type:'system',update,auto}); };
  const [userSettings, setUserSettings] = useState<UserSettings>(loadUserSettings);
  const [importQuota, setImportQuota] = useState<ImportQuotaState>(loadImportQuota);
  const [quotaPrompt, setQuotaPrompt] = useState<QuotaPrompt | null>(null);
  const [viewport, setViewport] = useState<Viewport>(() => compactCanvas(window.innerWidth, window.innerHeight) && window.matchMedia('(pointer: coarse)').matches ? { x: 12, y: 64, zoom: Math.min(1, (window.innerWidth - 16) / (cardWidth * 2 + 12)) } : { x: 120, y: 64, zoom: 1 });
  const viewportRef = useRef(viewport);
  const [canvasSelection, setCanvasSelection] = useState<CanvasSelection>(emptyCanvasSelection);
  const [canvasActionAnnouncement, setCanvasActionAnnouncement] = useState('');
  const selectedIds = canvasSelection.itemIds;
  const selectedBoardIds = canvasSelection.boardIds;
  const activeSectionId = canvasSelection.sectionIds[0] ?? null;
  const resolveSelectionUpdate = (current: string[], update: string[] | ((current: string[]) => string[])) => typeof update === 'function' ? update(current) : update;
  const setSelectedIds = (update: string[] | ((current: string[]) => string[])) => setCanvasSelection((current) => ({ ...current, itemIds: resolveSelectionUpdate(current.itemIds, update), boardIds: [], sectionIds: [] }));
  const setSelectedBoardIds = (update: string[] | ((current: string[]) => string[])) => setCanvasSelection((current) => {
    const boardIds = resolveSelectionUpdate(current.boardIds, update);
    const children = new Set(board.outfits.filter((outfit) => boardIds.includes(outfit.id)).flatMap((outfit) => outfit.itemIds));
    return { ...current, itemIds: current.itemIds.filter((id) => !children.has(id)), boardIds, sectionIds: [] };
  });
  const setActiveSectionId = (id: string | null) => setCanvasSelection((current) => id
    ? { itemIds: [], boardIds: [], sectionIds: [id] }
    : { ...current, sectionIds: [] });
  const announceCanvasAction = (message: string) => {
    setCanvasActionAnnouncement('');
    window.setTimeout(() => setCanvasActionAnnouncement(message), 0);
  };
  const showCanvasNotice=(message:string,shownFor=2800)=>{
    announceCanvasAction(message);
    setProcessingLabel(message);
    window.setTimeout(()=>setProcessingLabel(current=>current===message?null:current),shownFor);
  };
  const [itemDetailsOpenId, setItemDetailsOpenId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'details' | 'look'>('details');
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [replacingPlaceholderId, setReplacingPlaceholderId] = useState<string | null>(null);
  const [placeholderDraft, setPlaceholderDraft] = useState({ url: '', title: '', brand: '', price: '', currency: 'USD', imageUrl: '' });
  const [layoutChoice, setLayoutChoice] = useState<LayoutPreset>('freeform');
  const [activeOutfitId, setActiveOutfitId] = useState<string | null>(null);
  const [boardSelectionOpen, setBoardSelectionOpen] = useState(false);
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [sectionStyleOpenId, setSectionStyleOpenId] = useState<string | null>(null);
  const [sectionMobileEditorId, setSectionMobileEditorId] = useState<string | null>(null);
  const [renamingOutfitId, setRenamingOutfitId] = useState<string | null>(null);
  const [outfitNameDraft, setOutfitNameDraft] = useState('');
  const outfitTitleInputRef=useRef<HTMLInputElement>(null);
  const titleEditRef=useRef<TitleEdit|null>(null);
  useLayoutEffect(()=>{
    if (renamingOutfitId) { outfitTitleInputRef.current?.focus({preventScroll:true}); outfitTitleInputRef.current?.select(); }
    else titleEditRef.current=null;
  },[renamingOutfitId]);
  const [selectedBoardElement, setSelectedBoardElement] = useState<BoardElementTarget | null>(null);
  const [boardElementInspectorOpen, setBoardElementInspectorOpen] = useState(false);
  const [inlineTextEdit, setInlineTextEdit] = useState<{ outfitId: string; elementId: string; x: number; y: number } | null>(null);
  const inlineTextOriginal = useRef<BoardElement | null>(null);
  const [textMenu, setTextMenu] = useState<{ outfitId: string; elementId: string; x: number; y: number } | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [addDestinationId,setAddDestinationId]=useState('');
  const [isManual, setIsManual] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFinding, setIsFinding] = useState(false);
  const [leftOut, setLeftOut] = useState(isLeftOut);
  const [isSizingOpen, setIsSizingOpen] = useState(false);
  const [sharedCollection, setSharedCollection] = useState<SharedCollection<Board> | null>(sharedCollectionFromLocation);
  const [sharedSelectedIds, setSharedSelectedIds] = useState<string[]>([]);
  const [savedCollections, setSavedCollections] = useState<SavedCollectionReference[]>(loadSavedCollectionReferences);
  const [isSavedCollectionsOpen, setIsSavedCollectionsOpen] = useState(false);
  const [savedLinks, setSavedLinks] = useState(loadSavedLinks);
  const [lastShareLink, setLastShareLink] = useState('');
  const [sharePanelOpen,setSharePanelOpen]=useState(false);
  const shareStripRef=useRef<HTMLDivElement|null>(null);
  const [confirmClearBoard, setConfirmClearBoard] = useState(false);
  const [isClosetOpen, setIsClosetOpen] = useState(false);
  const [closetCategory, setClosetCategory] = useState<string>('All');
  const [draft, setDraft] = useState(blankDraft);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const showBoardFull = () => {
    setProcessingLabel(BOARD_FULL_MESSAGE);
    window.setTimeout(() => setProcessingLabel(current => current === BOARD_FULL_MESSAGE ? null : current), 4000);
  };
  useEffect(()=>{let snapshot:PublicShareSnapshot;try{const raw=sessionStorage.getItem(SHARE_COPY_KEY);if(!raw)return;snapshot=sanitizeShareSnapshot(JSON.parse(raw));}catch{return;}
    // After the 7 days a guest signs in first. The copy waits in this tab and is added to the account.
    if(account?.readOnly){window.history.replaceState(null,'',location.pathname);setProcessingLabel('Sign in to add this copy. It is waiting for you.');account.onSignIn();return;}
    sessionStorage.removeItem(SHARE_COPY_KEY);window.history.replaceState(null,'',location.pathname);const next=appendPublicCopy(board,snapshot);if(next){setBoard(next);count('share_copied');setProcessingLabel('Editable copy added to your canvas.');}else setProcessingLabel('Could not fit the copy. Your existing canvas was not changed.');},[]);
  const [alternativeItemId, setAlternativeItemId] = useState<string | null>(null);
  const [matchPicker, setMatchPicker] = useState<MatchPicker | null>(null);
  const [imageIntentPicker, setImageIntentPicker] = useState<ImageIntentPicker | null>(null);
  const [pieceSearchReview, setPieceSearchReview] = useState<PieceSearchReview | null>(null);
  const [quickAdd, setQuickAdd] = useState<QuickAdd | null>(null);
  const [quickAddError, setQuickAddError] = useState('');
  const [, refreshOverlayViewport] = useState(0);
  useEffect(()=>{const refresh=()=>refreshOverlayViewport(n=>n+1);window.addEventListener('resize',refresh);window.visualViewport?.addEventListener('resize',refresh);window.visualViewport?.addEventListener('scroll',refresh);return()=>{window.removeEventListener('resize',refresh);window.visualViewport?.removeEventListener('resize',refresh);window.visualViewport?.removeEventListener('scroll',refresh);};},[]);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenu | null>(null);
  const [itemMenu, setItemMenu] = useState<ItemMenu | null>(null);
  const [boardMenu, setBoardMenu] = useState<BoardMenu | null>(null);
  const [contextInput,setContextInput] = useState<'pointer'|'touch'>('pointer');
  const sheetSwipeRef = useRef<{id:number;y:number}|null>(null);
  const [imagePicker, setImagePicker] = useState<ImagePicker | null>(null);
  const [selectionBox, setSelectionBox] = useState<SelectionState | null>(null);
  const [budgetEditorId, setBudgetEditorId] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [budgetCurrencyDraft, setBudgetCurrencyDraft] = useState('USD');
  const [budgetError, setBudgetError] = useState('');
  const [addUrlError, setAddUrlError] = useState('');
  const [editProductUrlError, setEditProductUrlError] = useState('');
  const showPrices = true;
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>(loadExchangeRateCache);
  const rateMetaRef = useRef<string | undefined>((() => { try { const cache = JSON.parse(window.localStorage.getItem(exchangeRateCacheKey) ?? 'null'); return cache?.updatedAt ?? (cache?.savedAt ? new Date(cache.savedAt).toISOString() : undefined); } catch { return undefined; } })());
  const rateRequestRef = useRef<Promise<void> | null>(null);
  const rateFetchAtRef = useRef(0);
  const refreshImportRates = () => {
    if (rateRequestRef.current) return rateRequestRef.current;
    if (Date.now() - rateFetchAtRef.current < 60 * 60_000) return Promise.resolve();
    const pending = (async () => {
      try {
        const response = await fetch('/api/exchange-rates', { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) return;
        const data = await response.json();
        const snapshot = snapshotRates(data?.rates, data?.updatedAt);
        if (!snapshot) return;
        rateMetaRef.current = snapshot.asOf; rateFetchAtRef.current = Date.now();
        setExchangeRates(snapshot.rates);
        window.localStorage.setItem(exchangeRateCacheKey, JSON.stringify({ savedAt: Date.now(), rates: snapshot.rates, updatedAt: snapshot.asOf }));
      } catch { /* Retain any cached rates and native currency totals. */ }
      finally { rateRequestRef.current = null; }
    })();
    rateRequestRef.current = pending; return pending;
  };
  const [deletionRequest, setDeletionRequest] = useState<DeletionRequest | null>(null);
  const [dropPreview,setDropPreview] = useState<DropPreview|null>(null);
  const [externalDropTarget,setExternalDropTarget]=useState<string|null>(null);
  const [neverAskBulkDelete, setNeverAskBulkDelete] = useState(false);
  // Fingers look around far more often than they edit, so a touch screen opens locked, with an Edit button.
  // An empty canvas has nothing to protect, and links that waited for a sign-in are about to be added.
  const [touchScreen, setTouchScreen] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const [editingMode, setEditingMode] = useState(() => {
    if (initialRole !== 'creator' || !touchScreen) return initialRole === 'creator';
    const { items, outfits, sections } = initialBoards.creator;
    let waiting = false;
    try { waiting = Boolean(sessionStorage.getItem(WAITING_LINKS_KEY)); } catch { /* storage is blocked */ }
    return waiting || !(items.length || outfits.length || sections?.length);
  });
  useEffect(() => {
    const pointer = window.matchMedia('(pointer: coarse)');
    // A mouse plugged into a tablet gets the computer's controls, which have no Edit button.
    const changed = () => { setTouchScreen(pointer.matches); if (!pointer.matches && devViewRef.current === 'creator') setEditingMode(true); };
    pointer.addEventListener('change', changed);
    return () => pointer.removeEventListener('change', changed);
  }, []);
  const [externalLinkItemId, setExternalLinkItemId] = useState<string | null>(null);
  const [neverAskExternalLink, setNeverAskExternalLink] = useState(false);
  const [quickAddUrl, setQuickAddUrl] = useState('');
  const [clipboard, setClipboard] = useState<{items:Item[];rects:Rect[];cut:boolean}|null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('select');
  const navigationMode = canvasMode === 'pan';
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const setNavigationMode = (enabled: boolean) => setCanvasMode(enabled ? 'pan' : 'select');
  const [layoutHeights, setLayoutHeights] = useState<LayoutSizes>({});
  const appShellRef = useRef<HTMLElement>(null);
  const lastOutsideSurfaceFocusRef = useRef<HTMLElement | null>(null);
  const accessibleSurfaceWasOpenRef = useRef(false);
  const lastAccessibleSurfaceVersionRef = useRef('');
  const boardRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const importQuotaRef = useRef(importQuota);
  const pendingImportKeysRef = useRef(new Set<string>());
  const panRef = useRef<PointerPosition | null>(null);
  const canvasGestureRef = useRef<CanvasGesture | null>(null);
  const touchPointersRef = useRef(new Map<number, PointerPosition>());
  const pinchGestureRef = useRef<PinchGesture | null>(null);
  const longPressRef = useRef<{ timer: number; target: HTMLElement; start: PointerPosition; pointerId: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressGestureClickUntilRef=useRef(0);
  const lastItemPointerTypeRef = useRef('mouse');
  const wheelPanRef = useRef({ x: 0, y: 0 });
  const wheelFrameRef = useRef<number | null>(null);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const pendingWheelZoomRef = useRef<{ anchor: PointerPosition; factor: number } | null>(null);
  const pinchFrameRef = useRef<number | null>(null);
  const pendingPinchViewportRef = useRef<Viewport | null>(null);
  const pendingPanRef = useRef({ x: 0, y: 0 });
  const panFrameRef = useRef<number | null>(null);
  const selectionFrameRef = useRef<number | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const dragPreviewFrameRef=useRef<number|null>(null);
  const resizeRef = useRef<ResizeState | null>(null);
  const outfitResizeRef = useRef<OutfitResizeState | null>(null);
  const boardResizeFrameRef=useRef<number|null>(null);
  const outfitDragRef = useRef<OutfitDragState | null>(null);
  const sectionDragRef = useRef<{ id: string; start: PointerPosition; snapshot: ReturnType<typeof sectionSnapshot> } | null>(null);
  const sectionResizeRef = useRef<{ id:string; start:PointerPosition; rect:Rect; content:Rect|null; corner:'nw'|'ne'|'sw'|'se' } | null>(null);
  const sectionTapRef = useRef<{ id: string; at: number } | null>(null);
  const productTapRef = useRef<{ id: string; at: number } | null>(null);
  const cameraAreaRef=useRef<Rect|null>(null);
  const zoomAnchorRef=useRef<PointerPosition|null>(null);
  const settleAtRef=useRef<(view:Viewport,anchor:PointerPosition)=>void>(()=>{});
  const refitRef=useRef<(previous:Rect,area:Rect)=>void>(()=>{}),openingViewRef=useRef(()=>{});
  if (!panRef.current && !pinchGestureRef.current && wheelFrameRef.current === null && wheelCommitTimerRef.current === null) viewportRef.current = viewport;
  const canvasContentRef=useRef<Rect|null>(null);
  /** The camera may look anywhere on the page, and may put what is on it anywhere on screen. */
  const holdCamera = (next: Viewport, area: Rect, panning: boolean): Viewport => {
    const held=clampCameraToPage(next,area,cameraReach(board.canvasSize ?? DEFAULT_CANVAS_SIZE,canvasContentRef.current,area,next.zoom));
    if(!panning)return held;
    // Never tug the canvas back in the middle of a drag; only stop it going further out.
    const now=viewportRef.current,axis=(wanted:number,limit:number,at:number)=>wanted<limit?Math.min(limit,Math.max(wanted,at)):Math.max(limit,Math.min(wanted,at));
    return {...held,x:axis(next.x,held.x,now.x),y:axis(next.y,held.y,now.y)};
  };
  const writeWorldViewport = (next: Viewport, panning = false) => {
    const bounds=cameraAreaRef.current?undefined:boardRef.current?.getBoundingClientRect();
    const area=cameraAreaRef.current??(bounds?responsiveAreaRef.current(bounds):null);
    const clamped = area ? holdCamera(next, area, panning) : next;
    viewportRef.current = clamped;
    const world = worldRef.current;
    if (!world) return;
    world.style.setProperty('--world-x', `${clamped.x}px`);
    world.style.setProperty('--world-y', `${clamped.y}px`);
    world.style.setProperty('--world-zoom', String(clamped.zoom));
  };
  const flushPanFrame = () => {
    if (panFrameRef.current !== null) window.cancelAnimationFrame(panFrameRef.current);
    panFrameRef.current = null;
    const delta = pendingPanRef.current;
    pendingPanRef.current = { x: 0, y: 0 };
    if (delta.x || delta.y) writeWorldViewport({ ...viewportRef.current, x: viewportRef.current.x + delta.x, y: viewportRef.current.y + delta.y }, true);
  };
  const flushPinchFrame = () => {
    if (pinchFrameRef.current !== null) window.cancelAnimationFrame(pinchFrameRef.current);
    pinchFrameRef.current = null;
    if (pendingPinchViewportRef.current) writeWorldViewport(pendingPinchViewportRef.current);
    pendingPinchViewportRef.current = null;
  };
  const scheduleWheelCommit = () => {
    if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
    wheelCommitTimerRef.current = window.setTimeout(() => {
      wheelCommitTimerRef.current = null;
      const anchor=zoomAnchorRef.current;zoomAnchorRef.current=null;
      if(anchor)settleAtRef.current(viewportRef.current,anchor);
      else setViewport(viewportRef.current);
    }, 90);
  };
  useLayoutEffect(() => {
    const bounds=boardRef.current?.getBoundingClientRect();
    if(bounds)cameraAreaRef.current=responsiveAreaRef.current(bounds);
    writeWorldViewport(viewport, true);
  }, [viewport]);
  const canvasStartTargetRef = useRef<EventTarget | null>(null);
  const suppressSectionClickRef = useRef(false);
  const sectionGestureMovedRef = useRef(false);
  const boardElementDragRef = useRef<BoardElementDragState | null>(null);
  const boardElementResizeRef = useRef<BoardElementResizeState | null>(null);
  const selectionRef = useRef<SelectionState | null>(null);
  const cropDrawRef = useRef<PointerPosition | null>(null);
  const itemMovedRef = useRef(false);
  const importAttemptsRef = useRef(new Map<string,string>());
  const importControllersRef = useRef(new Map<string,AbortController>());
  const enrichmentAttempts = useRef(new Set<string>());
  const enrichmentActive = useRef(0);

  useEffect(() => {
    if (board.locked || dragRef.current || resizeRef.current || outfitResizeRef.current || !board.outfits.some(o => o.fitGroupedContents && !o.locked)) return;
    const changes = new Map<string, Rect>();
    for (const outfit of board.outfits) {
      if (!outfit.fitGroupedContents || outfit.clipContents || outfit.locked || outfit.presentation?.layeredTemplate || outfit.presentation?.visualTemplate) continue;
      const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
      if (!bounds || !bounds.members.length) continue;
      const frame = {x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
      const cards = bounds.members.map(item => ({x:item.x,y:item.y,width:itemCardWidth(item,outfit)*itemScale(item),height:itemHeight(item,layoutHeights,outfit)}));
      if (cards.every(card => contains(frame,card))) continue;
      const next = fitContentFrame(cards, pageRect(), {top:8,right:8,bottom:8,left:8},frame);
      if (next) changes.set(outfit.id,next);
    }
    if (changes.size) setBoardSystem(current => ({...current,outfits:current.outfits.map(o => { const r=changes.get(o.id); return r?{...o,customLeft:r.x,customTop:r.y,customWidth:r.width,customHeight:r.height}:o; })}), true);
  }, [board.items, board.outfits, layoutHeights]);

  useLayoutEffect(() => {
    const canvas = boardRef.current;
    if (!canvas) return;
    const zoom = viewport.zoom;
    canvas.style.setProperty('--canvas-zoom', String(zoom));
    canvas.style.setProperty('--canvas-inverse-zoom', String(1 / zoom));
    canvas.style.setProperty('--canvas-outline-width', `${2 / zoom}px`);
    canvas.style.setProperty('--canvas-outline-offset', `${7 / zoom}px`);
    canvas.style.setProperty('--canvas-badge-offset', `${5 / zoom}px`);
    canvas.style.setProperty('--canvas-indicator-offset', `${13 / zoom}px`);
    canvas.style.setProperty('--canvas-handle-offset', `${4 / zoom}px`);
    canvas.dataset.zoom = semanticZoomState(zoom);
  }, [viewport.zoom]);

  useEffect(() => {
    const shell = appShellRef.current;
    if (!shell) return;
    const updateLayoutState = () => {
      const { width, height } = shell.getBoundingClientRect();
      const styles = getComputedStyle(shell);
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const threshold = (token: string) => (Number.parseFloat(styles.getPropertyValue(token)) || 0) * rem;
      const compactMax = threshold('--layout-compact-max');
      const mediumMax = threshold('--layout-medium-max');
      const expandedMax = threshold('--layout-expanded-max');
      const shortHeightMax = threshold('--layout-short-height-max');
      shell.dataset.layoutState = width < compactMax ? 'compact' : width < mediumMax ? 'medium' : width < expandedMax ? 'expanded' : 'large';
      shell.dataset.shortHeight = String(height < shortHeightMax);
      shell.dataset.pointer = window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine';
      shell.dataset.hover = window.matchMedia('(hover: hover)').matches ? 'capable' : 'none';
      shell.dataset.orientation = window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape';
    };
    const updateChrome=()=>{const bar=shell.querySelector('.topbar'); if(bar)shell.style.setProperty('--actual-topbar-bottom',bar.getBoundingClientRect().bottom+'px');};
    const observer = new ResizeObserver(()=>{updateLayoutState();updateChrome();});
    const header=shell.querySelector('.topbar'); if(header)observer.observe(header);
    updateChrome();
    const updateKeyboardInset = () => {
      const visual = window.visualViewport;
      const layoutHeight = window.innerHeight;
      const visualHeight = visual?.height ?? layoutHeight;
      const visualTop = visual?.offsetTop ?? 0;
      const focusedField = document.activeElement instanceof HTMLElement
        && Boolean(document.activeElement.closest('input, textarea, select, [contenteditable="true"]'));
      const inset = focusedField && visual ? Math.max(0, layoutHeight - visualHeight - visualTop) : 0;
      shell.style.setProperty('--layout-viewport-height', `${layoutHeight}px`);
      shell.style.setProperty('--visual-viewport-height', `${visualHeight}px`);
      shell.style.setProperty('--visual-viewport-top', `${visualTop}px`);
      shell.style.setProperty('--virtual-keyboard-inset', `${inset}px`);
      if (inset > 0 && focusedField && visual) requestAnimationFrame(() => {
        const field = document.activeElement;
        if (!(field instanceof HTMLElement)) return;
        // The quick paste panel already tracks the keyboard with fixed positioning.
        // scrollIntoView here moves the visual viewport and makes the canvas jump.
        if (field.closest('.quick-add, .add-product-modal')) return;
        const top = visual.offsetTop;
        const bottom = top + visual.height;
        const rect = field.getBoundingClientRect();
        if (rect.bottom > bottom - 12 || rect.top < top + 12) field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    };
    observer.observe(shell);
    window.addEventListener('resize', updateLayoutState);
    window.addEventListener('resize', updateKeyboardInset);
    window.visualViewport?.addEventListener('resize', updateKeyboardInset);
    window.visualViewport?.addEventListener('scroll', updateKeyboardInset);
    document.addEventListener('focusin', updateKeyboardInset);
    document.addEventListener('focusout', updateKeyboardInset);
    window.matchMedia('(pointer: coarse)').addEventListener('change', updateLayoutState);
    window.matchMedia('(hover: hover)').addEventListener('change', updateLayoutState);
    window.matchMedia('(orientation: portrait)').addEventListener('change', updateLayoutState);
    updateLayoutState();
    updateKeyboardInset();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateLayoutState);
      window.removeEventListener('resize', updateKeyboardInset);
      window.visualViewport?.removeEventListener('resize', updateKeyboardInset);
      window.visualViewport?.removeEventListener('scroll', updateKeyboardInset);
      document.removeEventListener('focusin', updateKeyboardInset);
      document.removeEventListener('focusout', updateKeyboardInset);
      window.matchMedia('(pointer: coarse)').removeEventListener('change', updateLayoutState);
      window.matchMedia('(hover: hover)').removeEventListener('change', updateLayoutState);
      window.matchMedia('(orientation: portrait)').removeEventListener('change', updateLayoutState);
    };
  }, []);

  const accessibleSurfaceOpen = Boolean(
    isAdding || replacingPlaceholderId || isSettingsOpen || isSizingOpen || budgetEditorId
    || deletionRequest || sharedCollection || templatePickerOpen || isSavedCollectionsOpen
    || isClosetOpen || imagePicker || imageIntentPicker || pieceSearchReview || matchPicker || sharePanelOpen,
  );
  const accessibleSurfaceVersion = [
    sharePanelOpen && 'share', isAdding && 'add', replacingPlaceholderId && `replace:${replacingPlaceholderId}`,
    isSettingsOpen && 'settings', isSizingOpen && 'sizing', budgetEditorId && `budget:${budgetEditorId}`,
    deletionRequest && 'delete', sharedCollection?.id && `shared:${sharedCollection.id}`,
    templatePickerOpen && 'templates', isSavedCollectionsOpen && 'saved', isClosetOpen && 'purchases',
    imagePicker?.itemId && `images:${imagePicker.itemId}`,
    imageIntentPicker?.itemId && `image-intent:${imageIntentPicker.itemId}`,
    pieceSearchReview && `piece-review:${pieceSearchReview.index}:${pieceSearchReview.adjustingCrop}`,
    matchPicker?.itemId && `matches:${matchPicker.itemId}`,
  ].filter(Boolean).join('|');

  useLayoutEffect(() => {
    const app = appShellRef.current;
    if (!app) return;
    const surfaceChanged = accessibleSurfaceVersion !== lastAccessibleSurfaceVersionRef.current;
    if (accessibleSurfaceOpen && surfaceChanged) {
      if (!accessibleSurfaceWasOpenRef.current) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body && active !== document.documentElement
          && active.matches('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
          && !active.closest('[aria-modal="true"], .saved-collections-panel, .template-gallery, .closet-drawer, .share-link-toast, .inspector')) {
          lastOutsideSurfaceFocusRef.current = active;
        }
      }
      const surface = Array.from(app.querySelectorAll<HTMLElement>('[aria-modal="true"], .saved-collections-panel, .template-gallery, .closet-drawer'))
          .filter((element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'; })
          .at(-1);
      if (surface && !surface.contains(document.activeElement)) {
        const firstControl = surface.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
        (firstControl ?? surface).focus({ preventScroll: true });
      }
    } else if (!accessibleSurfaceOpen && accessibleSurfaceWasOpenRef.current) {
      const target = lastOutsideSurfaceFocusRef.current;
      const fallback = app.querySelector<HTMLButtonElement>('.settings-icon-button');
      lastOutsideSurfaceFocusRef.current = null;
      const returnTarget = target?.isConnected ? target : fallback;
      returnTarget?.focus({ preventScroll: true });
    }
    accessibleSurfaceWasOpenRef.current = accessibleSurfaceOpen;
    lastAccessibleSurfaceVersionRef.current = accessibleSurfaceVersion;
  }, [accessibleSurfaceOpen, accessibleSurfaceVersion]);

  // Capture a dated rate snapshot for imports and legacy cards; subsequent rate refreshes do not change the value of saved cards.
  useEffect(() => { void refreshImportRates(); }, []);
  useEffect(() => {
    if (!board.items.some(item => !item.placeholder && !item.fxSnapshot && hasValidProductPrice(item.price, item.currency))) return;
    const snapshot = snapshotRates(exchangeRates, rateMetaRef.current);
    if (!snapshot) return;
    setBoardSystem(current => {
      let changed = false;
      const items = current.items.map(item => {
        if (item.placeholder || item.fxSnapshot || !hasValidProductPrice(item.price, item.currency) || !snapshot.rates[item.currency]) return item;
        changed = true; return { ...item, fxSnapshot: snapshot };
      });
      return changed ? { ...current, items } : current;
    }, true);
  }, [board.items, exchangeRates]);

  // Observe unscaled DOM heights so wrapping text and font/image loads stay inside boards.
  const layoutIds = `${board.items.map((item) => item.id).join(',')}|${board.outfits.map((outfit) => outfit.id).join(',')}`;
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) => {
      if(outfitResizeRef.current)return; // previews must not feed back into model measurements
      setLayoutHeights((previous) => {
        const next = { ...previous };
        let changed = false;
        entries.forEach(({ target }) => {
          if (!(target instanceof HTMLElement)) return;
          const key = target.dataset.layoutKey;
          if (key && next[key] !== target.offsetHeight) {
            next[key] = target.offsetHeight;
            changed = true;
          }
        });
        return changed ? next : previous;
      });
    });
    boardRef.current?.querySelectorAll('[data-layout-key]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [layoutIds]);
  // A title already wrapped by a resize preview does not change size again, so measure it here too.
  useLayoutEffect(() => {
    if(outfitResizeRef.current)return;
    const headings=[...boardRef.current?.querySelectorAll<HTMLElement>('[data-layout-key^="header:"]')??[]].map(node=>[node.dataset.layoutKey!,node.offsetHeight] as const);
    setLayoutHeights(previous=>headings.every(([key,height])=>previous[key]===height)?previous:{...previous,...Object.fromEntries(headings)});
  }, [board.outfits]);

  // A single frame-coalesced path handles window resizing, split view and rotation.
  // It only changes how the canvas is shown. The saved places never move by themselves.
  const responsiveAreaRef = useRef<(canvas:DOMRect)=>Rect>(()=>({x:0,y:0,width:1,height:1}));
  responsiveAreaRef.current = canvas => { const a=canvasFitArea(canvas,false);return {x:a.left-canvas.left,y:a.top-canvas.top,width:a.width,height:a.height}; };
  useLayoutEffect(() => {
    const canvas=boardRef.current;
    if(!canvas)return;
    let previous=responsiveAreaRef.current(canvas.getBoundingClientRect());cameraAreaRef.current=previous;
    let token=0,settle=0;
    const reflow=()=>{
      token=0;
      if (dragRef.current||resizeRef.current||outfitDragRef.current||outfitResizeRef.current||pinchGestureRef.current||panRef.current||sectionDragRef.current||sectionResizeRef.current||boardElementDragRef.current||boardElementResizeRef.current) {settle=window.setTimeout(schedule,100);return;}
      const bounds=canvas.getBoundingClientRect(), area=responsiveAreaRef.current(bounds);
      const field=document.activeElement instanceof HTMLElement&&Boolean(document.activeElement.closest('input, textarea, select, [contenteditable="true"]'));
      const keyboard=field&&window.visualViewport&&window.innerHeight-window.visualViewport.height-window.visualViewport.offsetTop>100;
      if(keyboard) return;
      if(Math.abs(previous.width-area.width)<1&&Math.abs(previous.height-area.height)<1&&Math.abs(previous.x-area.x)<1&&Math.abs(previous.y-area.y)<1)return;
      cameraAreaRef.current=area;
      refitRef.current(previous,area);
      previous=area;
    };
    const schedule=()=>{if(!token)token=requestAnimationFrame(reflow);};
    const rotate=()=>{schedule();clearTimeout(settle);settle=window.setTimeout(schedule,180);};
    const observer=new ResizeObserver(schedule);
    observer.observe(canvas);
    const shell=appShellRef.current;
    for(const selector of ['.topbar','.canvas-toolbar','.account-notes']){const el=shell?.querySelector(selector);if(el)observer.observe(el);}
    window.addEventListener('resize',rotate);
    window.addEventListener('orientationchange',rotate);
    window.visualViewport?.addEventListener('resize',schedule);
    document.addEventListener('focusout',schedule);
    return()=>{observer.disconnect();cancelAnimationFrame(token);clearTimeout(settle);window.removeEventListener('resize',rotate);window.removeEventListener('orientationchange',rotate);window.visualViewport?.removeEventListener('resize',schedule);document.removeEventListener('focusout',schedule);};
  }, []);

  useLayoutEffect(()=>{
    const shell=appShellRef.current,strip=shareStripRef.current;
    if(!shell||!strip||!lastShareLink)return;
    const measure=()=>shell.style.setProperty('--share-canvas-top',Math.ceil(strip.getBoundingClientRect().bottom-shell.getBoundingClientRect().top+12)+'px');
    const observer=new ResizeObserver(measure);
    observer.observe(strip);
    const header=shell.querySelector('.topbar');if(header)observer.observe(header);
    window.addEventListener('resize',measure);measure();
    return ()=>{observer.disconnect();window.removeEventListener('resize',measure);shell.style.removeProperty('--share-canvas-top');};
  },[lastShareLink]);

  const savedBoardRef = useRef(history.board); savedBoardRef.current=history.board;
  // What the account was last told about. Cura tidying up by itself only counts once somebody has changed something.
  const reportedRef = useRef({ board: history.board, work: history.work, edited: false });
  // What this tab last read or wrote. Only real work here may replace what another tab saved.
  const workRef = useRef(history.work); workRef.current = history.work;
  const storedRef = useRef<{ board: Board; work: number; text: string | null; heard: boolean } | null>(null);
  storedRef.current ??= { board: history.board, work: history.work, text: readStored(boardKey), heard: false };
  /** Cura's own small adjustments are saved only while nobody else has touched the boards. */
  const hasNews = () => {
    const stored = storedRef.current!;
    return workRef.current !== stored.work || savedBoardRef.current !== stored.board && !stored.heard && readStored(boardKey) === stored.text;
  };
  const [saveStatus,setSaveStatus]=useState('Saved on this device');
  useEffect(() => {
    if (devView !== 'creator') return;
    if(failedBoardRecovery){setSaveStatus('Could not save — saved data needs recovery. Original data preserved.');return;}
    setSaveStatus('Saving…');
    const session=accountRef.current?.session;
    const save=()=>{if(session&&!session.open)return;const told=reportedRef.current,edited=workRef.current!==told.work||told.edited&&savedBoardRef.current!==told.board;reportedRef.current={board:savedBoardRef.current,work:workRef.current,edited:edited||told.edited};try {if(hasNews()){window.localStorage.setItem(boardKey, JSON.stringify(savedBoardRef.current));storedRef.current={board:savedBoardRef.current,work:workRef.current,text:readStored(boardKey),heard:false};}setSaveStatus('Saved on this device');} catch {setSaveStatus('Could not save — export or free browser storage');}accountRef.current?.onSaved(savedBoardRef.current,edited);};
    if(session){session.flush=save;session.read=()=>savedBoardRef.current;}
    const timer=window.setTimeout(save,350);
    const flush=()=>{if(document.visibilityState==='hidden')save();};
    document.addEventListener('visibilitychange',flush);window.addEventListener('pagehide',save);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',flush);window.removeEventListener('pagehide',save);};
  }, [history.board, devView]);
  // Group totals: what was bought, removed and put side by side. Never who, and nothing is kept on the device.
  const shoppingRef = useRef<ReturnType<typeof watchShopping> | null>(null);
  useEffect(() => {
    if (initialRole !== 'creator') return;
    const shopping = shoppingRef.current = watchShopping((name, detail) => count(name, undefined, detail)), leaving = () => { if (document.visibilityState === 'hidden') shopping.flush(); };
    document.addEventListener('visibilitychange', leaving); window.addEventListener('pagehide', shopping.flush);
    return () => { shopping.flush(); shoppingRef.current = null; document.removeEventListener('visibilitychange', leaving); window.removeEventListener('pagehide', shopping.flush); };
  }, []);
  useEffect(() => { if (devView === 'creator') shoppingRef.current?.see(history.board); }, [history.board, devView]);
  // Without an account, two open tabs share one set of boards. The one being looked at less keeps up with the other.
  useEffect(() => {
    if (boardKey !== storageKey) return;
    const keepUp = (event: StorageEvent) => {
      if (event.key !== boardKey || failedBoardRecovery || workRef.current !== storedRef.current!.work) return;
      if (readStored(boardKey) === storedRef.current!.text) return; // old news: this tab has saved since
      const newer = loadBoard(savedTemplates, boardKey);
      if (failedBoardRecovery) { failedBoardRecovery = false; return; }
      const view = viewportRef.current, untouched = placedRef.current && placedRef.current.view.x === view.x && placedRef.current.view.y === view.y && placedRef.current.view.zoom === view.zoom;
      storedRef.current = { board: newer, work: workRef.current, text: readStored(boardKey), heard: true };
      shoppingRef.current?.start(newer);
      flushSync(() => dispatchHistory({ type: 'reset', board: newer, heard: true }));
      if (untouched) requestAnimationFrame(() => openingViewRef.current());
    };
    window.addEventListener('storage', keepUp);
    return () => window.removeEventListener('storage', keepUp);
  }, [boardKey]);

  useEffect(() => {
    try { window.localStorage.setItem(userSettingsKey, JSON.stringify(userSettings)); } catch { /* storage full or blocked */ };
  }, [userSettings]);

  useEffect(() => {
    importQuotaRef.current = importQuota;
    writeStored(importQuotaKey, JSON.stringify(importQuota));
  }, [importQuota]);

  useEffect(() => {
    writeStored(savedCollectionsKey, JSON.stringify(savedCollections));
  }, [savedCollections]);

  useEffect(() => {
    if (!sharedCollection) return;
    const action = new URLSearchParams(window.location.search).get('action');
    const intendedAction: SharedIntent['action'] = action === 'editable-copy' ? 'editable-copy' : action === 'start-fresh' ? 'start-fresh' : 'save';
    writeStored(sharedIntentKey, JSON.stringify(sharedIntentFor(sharedCollection.id, intendedAction, savedCollections)));
  }, [sharedCollection, savedCollections]);

  useEffect(() => {
    if (!isSettingsOpen) setConfirmClearBoard(false);
  }, [isSettingsOpen]);

  useEffect(() => () => {
    if (wheelFrameRef.current !== null) window.cancelAnimationFrame(wheelFrameRef.current);
  }, []);


  const selectedItem = board.items.find((item) => item.id === selectedIds[0] && !item.placeholder) ?? null;
  useEffect(() => { setEditProductUrlError(''); }, [selectedItem?.id]);
  const compactTemplateProduct = Boolean(selectedItem && board.outfits.some((outfit) => outfit.presentation?.layeredTemplate && outfit.itemIds.includes(selectedItem.id)));
  const activeOutfit = board.outfits.find((outfit) => outfit.id === activeOutfitId) ?? null;
  const validSelectedBoardIds = selectedBoardIds.filter((id) => board.outfits.some((outfit) => outfit.id === id));
  const boardDeleteLabel = bulkBoardDeleteLabel(validSelectedBoardIds.length, board.outfits.length);
  const activeSection = board.sections?.find((section) => section.id === activeSectionId) ?? null;
  const activeBoardElement = selectedBoardElement
    ? board.outfits.find((outfit) => outfit.id === selectedBoardElement.outfitId)?.elements?.find((element) => element.id === selectedBoardElement.elementId) ?? null
    : null;
  const canvasObjectTabStop = selectedIds[0] ? `item:${selectedIds[0]}`
    : validSelectedBoardIds[0] ? `board:${validSelectedBoardIds[0]}`
      : canvasSelection.sectionIds[0] ? `section:${canvasSelection.sectionIds[0]}`
        : activeBoardElement && selectedBoardElement ? `element:${selectedBoardElement.outfitId}:${selectedBoardElement.elementId}`
          : board.sections?.[0] ? `section:${board.sections[0].id}`
            : board.outfits[0] ? `board:${board.outfits[0].id}`
              : board.items[0] ? `item:${board.items[0].id}`
                : board.outfits.flatMap((outfit) => (outfit.elements ?? []).map((element) => `element:${outfit.id}:${element.id}`))[0] ?? null;
  // The tip has done its job once something is open, and would only sit on top of it.
  useEffect(() => { if (itemMenu || boardMenu || itemDetailsOpenId || isAdding) setProcessingLabel(current => current === touchTip ? null : current); }, [itemMenu, boardMenu, itemDetailsOpenId, isAdding]);
  const inspectorOpen = devView !== 'visitor' && Boolean((selectedItem && itemDetailsOpenId === selectedItem.id) || (activeOutfit && !selectedItem && !activeBoardElement) || (boardElementInspectorOpen && activeBoardElement));
  useLayoutEffect(() => {
    if (!inspectorOpen || !selectedItem) return;
    const placeInspector = () => {
      const inspector = appShellRef.current?.querySelector<HTMLElement>('.selected-product-inspector');
      const item = appShellRef.current?.querySelector<HTMLElement>(`.sticker[data-item-id="${CSS.escape(selectedItem.id)}"]`);
      if (!inspector || !item) return;
      // Touch screens use the docked sheet from the stylesheet instead of floating beside the card.
      const shell = appShellRef.current;
      if (shell?.dataset.layoutState === 'compact' || shell?.dataset.pointer === 'coarse') {
        for (const side of ['left', 'top', 'right', 'bottom', 'max-height']) inspector.style.removeProperty(side);
        return;
      }
      const itemRect = item.getBoundingClientRect();
      const panelRect = inspector.getBoundingClientRect();
      const gap = 10;
      const visual=window.visualViewport;
      const fitsRight = itemRect.right + gap + panelRect.width <= (visual?.offsetLeft??0)+(visual?.width??window.innerWidth)-10;
      const position = floatingPosition(fitsRight?itemRect.right+gap:itemRect.left-panelRect.width-gap,itemRect.top,panelRect.width,panelRect.height);
      const {left,top}=position;
      inspector.style.maxHeight=position.maxHeight+'px';
      inspector.style.left = `${left}px`;
      inspector.style.top = `${top}px`;
      inspector.style.right = 'auto';
      inspector.style.bottom = 'auto';
    };
    placeInspector();
    window.addEventListener('resize', placeInspector);
    window.visualViewport?.addEventListener('resize',placeInspector);window.visualViewport?.addEventListener('scroll',placeInspector);
    return () => {window.removeEventListener('resize', placeInspector);window.visualViewport?.removeEventListener('resize',placeInspector);window.visualViewport?.removeEventListener('scroll',placeInspector);};
  }, [inspectorOpen, selectedItem?.id, selectedItem?.x, selectedItem?.y, viewport]);
  useEffect(() => {
    if (!inspectorOpen) return;
    requestAnimationFrame(() => {
      const inspector = appShellRef.current?.querySelector<HTMLElement>('.inspector');
      if (!inspector || inspector.contains(document.activeElement)) return;
      const firstControl = inspector.querySelector<HTMLElement>('button[aria-label="Close inspector"], input:not([type="checkbox"]):not([type="file"]), select, textarea');
      firstControl?.focus({ preventScroll: true });
    });
  }, [inspectorOpen]);
  const selectedItemPresentation = selectedItem ? resolveItemPresentation(board.outfits.find((outfit) => outfit.itemIds.includes(selectedItem.id))?.presentation, selectedItem.presentation) : null;

  useEffect(() => {
    setLayoutChoice(activeOutfit?.presentation?.layoutPreset ?? 'freeform');
  }, [activeOutfitId]);

  const boughtItems = useMemo(() => {
    const unique = new Map<string, Item>();
    board.items.filter((item) => item.bought).forEach((item) => unique.set(item.sourceUrl.trim().toLowerCase() || `item:${item.id}`, item));
    return [...unique.values()];
  }, [board.items]);

  const closetFilteredItems = useMemo(() => {
    if (closetCategory === 'All') return boughtItems;
    return boughtItems.filter((item) => closetCategoryFor(`${item.title} ${item.brand} ${item.notes}`) === closetCategory);
  }, [boughtItems, closetCategory]);

  const closetTotal = useMemo(() => spentSummary(boughtItems, userSettings.preferredCurrency, exchangeRates), [boughtItems, userSettings.preferredCurrency, exchangeRates]);

  const allowNewExternalImport = (url: string): boolean => {
    const key = canonicalImportKey(url);
    if (importQuotaRef.current.importedProductKeys.includes(key) || pendingImportKeysRef.current.has(key)) return true;
    const pending = pendingImportKeysRef.current.size;
    const reservedState = importQuotaRef.current.tier === 'guest'
      ? { ...importQuotaRef.current, guestUsed: importQuotaRef.current.guestUsed + pending }
      : { ...importQuotaRef.current, monthlyUsed: importQuotaRef.current.monthlyUsed + pending };
    const status = quotaStatus(reservedState, url);
    if (status.allowed) return true;
    importQuotaRef.current = { ...importQuotaRef.current, pendingUrl: url };
    setImportQuota(importQuotaRef.current);
    setQuotaPrompt({ reason: status.reason ?? 'monthly-limit', pendingUrl: url });
    outOfImportsRef.current = true;
    return false;
  };
  const outOfImportsRef = useRef(false);
  // One clear message instead of two windows on top of each other.
  const keepWaitingLinks = (urls: string[]): boolean => {
    if (!outOfImportsRef.current) return false;
    if (importQuotaRef.current.tier === 'guest') try { sessionStorage.setItem(WAITING_LINKS_KEY, urls.join(' ')); } catch { /* storage is blocked */ }
    setQuotaPrompt((current) => current && { ...current, waiting: urls.length });
    return true;
  };
  useEffect(() => {
    if (importQuotaRef.current.tier === 'guest') return;
    let links = '';
    try { links = sessionStorage.getItem(WAITING_LINKS_KEY) ?? ''; sessionStorage.removeItem(WAITING_LINKS_KEY); } catch { /* storage is blocked */ }
    if (!links) return;
    setDraft((current) => ({ ...current, sourceUrl: links })); setIsAdding(true);
  }, []);

  const completeExternalImport = (url: string) => {
    pendingImportKeysRef.current.delete(canonicalImportKey(url));
    setImportQuota((current) => {
      const next = recordSuccessfulImport(current, url);
      importQuotaRef.current = next;
      const status = quotaStatus(next, 'https://quota-warning.invalid/new-product');
      if (status.warning) {
        setProcessingLabel(status.warning);
        window.setTimeout(() => setProcessingLabel(null), 2600);
      }
      return next;
    });
  };

  const reserveExternalImport = (url: string): boolean => {
    if (!allowNewExternalImport(url)) return false;
    const key = canonicalImportKey(url);
    if (!importQuotaRef.current.importedProductKeys.includes(key)) pendingImportKeysRef.current.add(key);
    return true;
  };

  const releaseExternalImport = (url: string) => pendingImportKeysRef.current.delete(canonicalImportKey(url));

  const addAnchorRef = useRef<PointerPosition | null>(null);
  const openAddLink = (event?: React.MouseEvent<HTMLElement>) => {
    if(!editingMode || board.locked)return;
    const rect=boardRef.current?.getBoundingClientRect();
    addAnchorRef.current=rect?clientToBoard(rect.left+rect.width/2,rect.top+rect.height/2):null;
    if (event?.currentTarget instanceof HTMLElement) lastOutsideSurfaceFocusRef.current = event.currentTarget;
    setAddUrlError('');
    const selected=board.outfits.find(o=>o.id===(activeOutfitId??(validSelectedBoardIds.length===1?validSelectedBoardIds[0]:''))&&!o.locked);
    setAddDestinationId(selected?.id??'');
    setIsAdding(true);
  };

  const addItem = async (position?: PointerPosition) => {
    const urls=pastedUrls(draft.sourceUrl).filter(url=>!isDirectImageUrl(url));
    if(!urls.length){setAddUrlError('Enter a product page URL.');return;}
    const parsedPrice=Number.parseFloat(draft.price);
    const manual:Partial<Item>={...(draft.title.trim()?{title:draft.title.trim(),titleManual:true}:{}),
      ...(draft.brand.trim()?{brand:normalizeBrandDisplay(draft.brand),brandManual:true}:{}),
      ...(Number.isFinite(parsedPrice)&&parsedPrice>=0?{price:parsedPrice,priceManual:true,currency:draft.currency}:{}),
      ...(draft.color.trim()?{color:draft.color.trim(),colorManual:true}:{}),
      ...(draft.size.trim()?{size:draft.size.trim(),sizeManual:true}:{}),
      ...(draft.notes.trim()?{notes:draft.notes.trim()}:{}),
      ...(draft.imageUrl.trim()?{imageUrl:draft.imageUrl.trim(),isUserImage:true}:{}),
    };
    const occupied=board.items.map(itemRect), anchor=position??addAnchorRef.current??clientToBoard(window.innerWidth/2,window.innerHeight/2);
    responsiveAutoFitRef.current=true;
    outOfImportsRef.current=false;
    const rejected=urls.filter(url=>!addLink(url,anchor,addDestinationId,1,occupied,manual));
    if(rejected.length&&keepWaitingLinks(rejected)){setDraft({...blankDraft,sourceUrl:rejected.join(' ')});setIsManual(false);setIsAdding(false);setAddUrlError('');return;}
    if(rejected.length){setDraft(d=>({...d,sourceUrl:rejected.join(' ')}));setAddUrlError('There is no room for some of these links. Choose another board, or make more space, and try again.');return;}
    setDraft(blankDraft);setIsManual(false);setIsAdding(false);setAddUrlError('');
  };

  const clientToBoard = (clientX: number, clientY: number): PointerPosition => {
    const rectangle = boardRef.current?.getBoundingClientRect();
    if (!rectangle) return { x: 360, y: 170 };
    return {
      x: (clientX - rectangle.left - viewportRef.current.x) / viewportRef.current.zoom,
      y: (clientY - rectangle.top - viewportRef.current.y) / viewportRef.current.zoom,
    };
  };


  const addSticker = (imageUrl: string, position: PointerPosition, title: string, label = '', extras: Partial<Item> = {}): Item | null => {
    const existing = board.items.find((item) => item.imageUrl === imageUrl);
    if (existing) {
      setSelectedIds([existing.id]);
      return null;
    }
    const boundedPosition = findOpenPlacement(position,{width:cardWidth,height:cardHeight},wholeCanvasRect(),[...boardFrames().map(b=>b.rect),...board.items.map(itemRect)],12);
    if(!boundedPosition){showCanvasNotice('The canvas is full. Make more space and try again.');return null;}
    const newItem: Item = {
      id: crypto.randomUUID(),
      title,
      brand: '',
      sourceUrl: '',
      imageUrl,
      price: null,
      currency: userSettings.preferredCurrency || 'USD',
      color: '',
      size: '',
      colorOptions: [],
      sizeOptions: [],
      availability: '',
      availabilityVerified: false,
      notes: label ? 'Detected: ' + label : '',
      unsure: true,
      x: boundedPosition.x,
      y: boundedPosition.y,
      createdAt: new Date().toISOString(),
      resolutionStatus: 'PARTIAL',
      fieldSources: extras.fieldSources ?? (extras.isUserImage ? { imageUrl: 'user_edit' } : {}),
      ...extras,
      locked: false,
    };

    setBoard((current) => ({ ...current, items: [...current.items, newItem] }));
    setSelectedIds([newItem.id]);
    return newItem;
  };

  // The "More" menu is a native disclosure, which would otherwise stay open over the canvas.
  useEffect(() => {
    const close = (event: Event) => {
      const menu = appShellRef.current?.querySelector<HTMLDetailsElement>('details.canvas-more[open]');
      if (!menu) return;
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', close, true);
    return () => { document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', close, true); };
  }, []);

  // Small screens show only part of the page, so move to a card as soon as it is added.
  const revealItemIdRef = useRef<string | null>(null);
  const looseItems = () => board.items.filter((entry) => !board.outfits.some((outfit) => outfit.itemIds.includes(entry.id)));
  const onPhone = () => phoneWidth(window.innerWidth, window.innerHeight);
  const loosePlacement = (position: PointerPosition, size: { width: number; height: number }, occupied: Rect[]) => {
    if (!onPhone()) return findOpenPlacement(position, size, pageRect(), occupied, 12) ?? findOpenPlacement(position, size, wholeCanvasRect(), occupied, 12);
    const loose = looseItems().map(itemRect);
    const origin = loose.length
      ? { x: Math.min(...loose.map((r) => r.x)), y: Math.min(...loose.map((r) => r.y)) }
      : { x: position.x - size.width - 6, y: position.y - size.height / 2 };
    // Keep filling downwards, past the bottom of the page if needed; adding the card grows the page.
    return findColumnPlacement(origin, size, { ...pageRect(), height: MAX_CANVAS_SIZE.height }, occupied, 12);
  };
  const showColumns = (focus?: Item) => {
    const canvas = boardRef.current?.getBoundingClientRect();
    if (!canvas) return false;
    const { units, groups } = savedCanvas(), offsets = tidyUnits(units, { width: cardWidth * 2 + 12, height: Infinity }, groups), cards = unitsAt(units, offsets);
    const next = columnsCamera(cards.filter(unit => unit.loose).map(unit => unit.rect), responsiveAreaRef.current(canvas), cardWidth * 2 + 12, focus && cards.find(unit => unit.id === itemUnit(focus.id))?.rect);
    if (!next) return false;
    showFrame({ view: next, offsets });
    return true;
  };
  // Tidying may have moved it since it was added, so look up where it is shown now.
  const boardNowRef = useRef(board); boardNowRef.current = board;
  const revealBoard = (id: string) => requestAnimationFrame(() => {
    const unit = canvasUnits(boardNowRef.current).find(entry => entry.id === boardUnit(id)), area = usableArea();
    if (unit && area) setViewport(revealCameraRect(unit.rect, area, viewportRef.current));
  });
  const revealItem = ({ id }: Item) => {
    const canvas = boardRef.current?.getBoundingClientRect(), item = boardNowRef.current.items.find(entry => entry.id === id);
    if (!canvas || !item) return;
    // The drawn card is a better height than the estimate used before it has been measured.
    const box = itemRect(item);
    const drawn = boardRef.current?.querySelector<HTMLElement>(`.sticker[data-item-id="${CSS.escape(item.id)}"]`)?.getBoundingClientRect();
    if (drawn?.height) box.height = drawn.height / viewportRef.current.zoom;
    if (onPhone() && looseItems().some((entry) => entry.id === item.id) && showColumns(item)) return;
    const next = revealCameraRect(box, responsiveAreaRef.current(canvas), viewportRef.current);
    if (next !== viewportRef.current) setViewport(next);
  };
  // Wait for closing sheets and returning toolbars to settle, or the resize handling moves the camera back.
  const revealSoon = (item: Item) => window.setTimeout(() => revealItem(item), 120);
  useEffect(() => {
    const item = board.items.find((entry) => entry.id === revealItemIdRef.current);
    if (!item) return;
    revealItemIdRef.current = null;
    revealSoon(item);
  }, [board.items]);

  // The same product added twice: say so, and let the person decide.
  const [repeatedItemId, setRepeatedItemId] = useState<string | null>(null);

  // Looks up today's price and shows it beside the saved one. Nothing changes until the person agrees.
  type PriceCheck = { itemId: string; state: 'looking' | 'found' | 'same' | 'missing' | 'wait'; price?: number; currency?: string; minutes?: number };
  const [priceCheck, setPriceCheck] = useState<PriceCheck | null>(null);
  const checkPrice = async (item: Item) => {
    const url = productLink(item.sourceUrl);
    if (!url || !hasValidProductPrice(item.price, item.currency)) return;
    const since = Date.now() - Date.parse(item.priceCheckedAt ?? '');
    if (since < 60 * 60_000) { setPriceCheck({ itemId: item.id, state: 'wait', minutes: Math.max(1, Math.ceil(60 - since / 60_000)) }); return; }
    setPriceCheck({ itemId: item.id, state: 'looking' });
    count('price_check', url);
    let found: PriceCheck = { itemId: item.id, state: 'missing' };
    try {
      const response = await fetch('/api/extract-product', { method: 'POST', signal: AbortSignal.timeout(50_000),
        headers: { 'Content-Type': 'application/json', ...quietHeader(), ...await accountRef.current?.authHeader() }, body: JSON.stringify({ url, checking: true }) });
      const answer: { price?: string; currency?: string; priceEstimated?: boolean; priceStale?: boolean } = response.ok ? await response.json() : {};
      const price = Number.parseFloat(answer.price ?? ''), currency = (answer.currency ?? '').toUpperCase();
      if (hasValidProductPrice(price, currency) && price > 0 && !answer.priceEstimated && !answer.priceStale) {
        found = { itemId: item.id, state: price === item.price && currency === item.currency ? 'same' : 'found', price, currency };
        setBoardSystem(current => ({ ...current, items: current.items.map(entry => entry.id === item.id ? { ...entry, priceCheckedAt: new Date().toISOString() } : entry) }));
      }
    } catch { /* shown as not found */ }
    setPriceCheck(current => current?.itemId === item.id ? found : current);
  };
  const acceptFoundPrice = () => {
    const found = priceCheck;
    if (found?.state !== 'found' || found.price === undefined || !found.currency) return;
    const { price, currency } = found, at = new Date().toISOString();
    setBoard(current => ({ ...current, items: current.items.map(item => item.id !== found.itemId || item.price === null ? item : {
      ...item, price, currency, firstPrice: item.firstPrice ?? { price: item.price, currency: item.currency, savedAt: item.createdAt },
      priceManual: false, priceEstimated: false, priceStale: false, currencyAssumed: false, fxSnapshot: item.currency === currency ? item.fxSnapshot : undefined,
      lastChecked: at, priceHistory: [...(item.priceHistory ?? []), { checkedAt: at, price }].slice(-24),
    }) }));
    setPriceCheck(null);
    announceCanvasAction('Price updated.');
  };

  const addLink = (rawUrl: string, position: PointerPosition, targetBoardId?: string, initialScale = 1, occupied: Rect[] = board.items.map(itemRect), manual:Partial<Item> = {}): boolean => {
    if (!editingMode || board.locked) return false;
    const normalizedUrl = normaliseProductUrl(rawUrl);
    if (!normalizedUrl || isDirectImageUrl(normalizedUrl)) return false;
    const sourceUrl = rawUrl.trim();

    const existing = board.items.find((item) => productLink(item.sourceUrl) === normalizedUrl);
    if (existing) {
      setSelectedIds([existing.id]);
      revealSoon(existing);
      announceCanvasAction('Product already saved. Selected existing item.');
      setRepeatedItemId(existing.id);
      return true;
    }
    const destination = board.outfits.find(o => o.id === (targetBoardId ?? activeOutfitId));
    if (destination?.locked) {showCanvasNotice('Unlock the destination board first.');return false;}
    // Say so before anything is fetched, so a full board never costs a paid import.
    if (destination && destination.itemIds.filter(id => !board.items.find(item => item.id === id)?.placeholder).length >= MAX_BOARD_ITEMS) {showBoardFull();return false;}
    const frame = destination ? getOutfitBounds(destination,board.items,layoutHeights) : null;
    // On a phone a new product matches the size of the ones already on the board.
    if (frame?.members.length && onPhone()) { const widths = frame.members.map(item => itemRect(item).width).sort((a, b) => a - b); initialScale = Math.max(.35, Math.min(initialScale, widths[widths.length >> 1] / cardWidth)); }
    const proposed={...position,width:itemCardWidth({scale:initialScale} as Item,destination)*initialScale,height:itemArtworkHeight({scale:initialScale} as Item,destination)*initialScale+120};
    const targetRect=frame?{x:frame.left,y:frame.top,width:frame.width,height:frame.height}:null;
    // Other boards move aside when this one grows, so what is on them must not push the new product away.
    const elsewhere=targetRect&&destination?board.items.filter(item=>!destination.itemIds.includes(item.id)).map(itemRect).filter(rect=>!overlaps(rect,targetRect)):[];
    const inTheWay=occupied.filter(rect=>!elsewhere.some(other=>other.x===rect.x&&other.y===rect.y&&other.width===rect.width&&other.height===rect.height));
    const placement=targetRect&&destination?placeBoardCard(targetRect,proposed,wholeCanvasRect(),inTheWay,{header:boardHeaderLayout(destination,targetRect,layoutHeights[`header:${destination.id}`])?.inset??Math.max(92,(layoutHeights[`header:${destination.id}`]??68)+24),fixedFrame:destination.presentation?.layeredTemplate||destination.presentation?.visualTemplate,keepNarrow:onPhone(),gap:onPhone()?30:12}):null;
    const boundedPosition=destination?placement?.card:loosePlacement(position,proposed,[...occupied,...boardFrames().map(b=>b.rect)]);
    if (!boundedPosition || !reserveExternalImport(normalizedUrl)) return false;
    occupied.push({...boundedPosition,width:proposed.width,height:proposed.height});

    const newItem: Item = {
      id: crypto.randomUUID(),
      title: sourceBrand(normalizedUrl) ? sourceBrand(normalizedUrl) + ' product' : 'Saved product link',
      brand: '',
      retailer: normalizeRetailerDisplay(sourceBrand(normalizedUrl)),
      sourceUrl,
      imageUrl: '',
      price: null,
      currency: userSettings.preferredCurrency || 'USD',
      color: '',
      size: '',
      colorOptions: [],
      sizeOptions: [],
      availability: '',
      availabilityVerified: false,
      notes: '',
      unsure: false,
      isLoading: true,
      locked: false,
      x: boundedPosition.x,
      y: boundedPosition.y,
      scale: initialScale,
      createdAt: new Date().toISOString(),
      ...manual,
    };

    setBoard((current) => {
      const destination = current.outfits.find((outfit) => outfit.id === (targetBoardId ?? activeOutfitId));
      if (!destination) {
        return { ...current, items: [...current.items, newItem] };
      }
      const placed = { ...newItem, autoPlaced: false, locked: false };
      return { ...current, items: [...current.items, placed], outfits: current.outfits.map((outfit) => outfit.id === destination.id ? { ...outfit, itemIds: [...outfit.itemIds, newItem.id], ...(placement?{customLeft:placement.frame.x,customTop:placement.frame.y,customWidth:Math.max(outfit.customWidth??0,placement.frame.width),customHeight:Math.max(outfit.customHeight??0,placement.frame.height),preserveWhenEmpty:true,fitGroupedContents:!outfit.presentation?.layeredTemplate&&!outfit.presentation?.visualTemplate}: {}) } : outfit) };
    });
    setSelectedIds([newItem.id]);
    revealItemIdRef.current = newItem.id;
    void hydrateItemFromUrl(newItem.id, sourceUrl, true, false, true);
    return true;
  };

  const submitQuickAdd = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); addQuickLinks(quickAddUrl); };
  const addQuickLinks = (text: string) => {
    if (!quickAdd) return;
    const urls = pastedUrls(text).filter(url => !isDirectImageUrl(url));
    if (!urls.length) { setQuickAddError('Paste a complete product page link.'); return; }
    const accepted: string[] = [];
    outOfImportsRef.current = false;
    const occupied: Rect[] = board.items.map(itemRect);
    const scale = quickAdd.scale ?? 1;
    responsiveAutoFitRef.current = true;
    for (const url of urls) {
      if (addLink(url, quickAdd.position, quickAdd.boardId ?? '', scale, occupied)) accepted.push(url);
    }
    const remaining = urls.filter(url => !accepted.includes(url));
    if (remaining.length && keepWaitingLinks(remaining)) { setQuickAdd(null); setQuickAddUrl(''); setQuickAddError(''); return; }
    if (remaining.length) { setQuickAddUrl(remaining.join('\n')); setQuickAddError('There is no room for some of these links. Choose another board, or make more space, and try again.'); return; }
    setQuickAdd(null); setQuickAddUrl(''); setQuickAddError('');
  };

  const addImageAddress = (rawUrl: string, position: PointerPosition) => {
    const normalizedUrl = normaliseProductUrl(rawUrl);
    if (!normalizedUrl) return;
    const newItem = addSticker(normalizedUrl, position, 'Pasted image', '', { isUserImage: true });
    if (newItem) setImageIntentPicker({ itemId: newItem.id, pieces: [] });
  };

  const hydrateItemFromUrl = async (itemId: string, url: string, countsAsNewImport = false, background = false, alreadyReserved = false) => {
    if (countsAsNewImport && !alreadyReserved && !reserveExternalImport(url)) return;
    let siteRefused = false;
    const currentItem = board.items.find((candidate) => candidate.id === itemId);
    const roleAtStart = devViewRef.current;
    importControllersRef.current.get(itemId)?.abort();
    const controller = new AbortController(); importControllersRef.current.set(itemId, controller);
    const attempt = crypto.randomUUID(); importAttemptsRef.current.set(itemId, attempt);
    const stillCurrent = () => devViewRef.current === roleAtStart && importAttemptsRef.current.get(itemId) === attempt;
    const lockedFields = currentItem ? [
      currentItem.titleManual && 'title',
      currentItem.brandManual && 'brand',
      currentItem.priceManual && 'price',
      currentItem.priceManual && 'currency',
      currentItem.isUserImage && 'imageUrl',
      currentItem.colorManual && 'color',
      currentItem.sizeManual && 'size',
    ].filter((field): field is string => Boolean(field)) : [];
    setBoardSystem((current) => ({ ...current, items: current.items.map((item) => item.id === itemId ? { ...item, isLoading: true, importStatus: undefined } : item) }));
    if (!background) setProcessingLabel('Checking retailer details and trusted product results…');
    try {
      void refreshImportRates();
      const response = await fetch('/api/extract-product', {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...quietHeader(), ...await accountRef.current?.authHeader() },
        body: JSON.stringify({
          url,
          preferredCurrency: userSettings.preferredCurrency,
          lockedFields,
          rejectedImages: Object.entries(currentItem?.brokenImages ?? {}).filter(([, at]) => Date.now() - at < 15 * 60_000).map(([image]) => image),
          existing: currentItem ? {
            title: currentItem.title,
            brand: currentItem.brand,
            price: currentItem.price,
            currency: currentItem.currency,
            imageUrl: currentItem.imageUrl,
            color: currentItem.color,
            size: currentItem.size,
          } : {},
        }),
      });
      if (!stillCurrent()) return;
      if (!response.ok) throw Object.assign(new Error('Product import unavailable'), { importStatus: response.status === 429 ? 'rate_limited' : response.status === 403 ? 'blocked_site' : 'unavailable' });
      if (countsAsNewImport) completeExternalImport(url);
      const extracted: { importStatus?: string; title?: string; brand?: string; retailer?: string; imageUrl?: string; imageIsGuess?: boolean; imageUrls?: string[]; price?: string; estimateLow?: string; estimateHigh?: string; priceEstimated?: boolean; priceStale?: boolean; currency?: string; currencyAssumed?: boolean; priceInfo?: Record<string, unknown> | null; availability?: string; availabilityVerified?: boolean; stockCount?: string; colors?: string[]; sizes?: string[]; priceReference?: string; imageFallbackTried?: boolean; productId?: string; variantId?: string; resolutionStatus?: Item['resolutionStatus']; fieldSources?: Record<string, string>; fieldConfidence?: Record<string, string> } = await response.json();
      const price = Number.parseFloat(extracted.price ?? '');
      const change: Partial<Item> = { importStatus: extracted.importStatus };
      if (extracted.title && !currentItem?.titleManual) change.title = extracted.title;
      if (extracted.brand && !currentItem?.brandManual) change.brand = normalizeBrandDisplay(extracted.brand);
      if (extracted.retailer) change.retailer = normalizeRetailerDisplay(extracted.retailer);
      if (hasValidProductPrice(price, extracted.currency || '')) { change.price = price; change.priceEstimated = extracted.priceEstimated ?? false; }
      if (hasValidProductPrice(price, extracted.currency || '')) {
        change.priceStale = Boolean(extracted.priceStale);
        if (extracted.priceInfo) change.priceInfo = extracted.priceInfo;
      }
      change.estimateLow = extracted.estimateLow ? Number(extracted.estimateLow) : undefined;
      change.estimateHigh = extracted.estimateHigh ? Number(extracted.estimateHigh) : undefined;
      if (extracted.priceReference) change.priceReference = extracted.priceReference;
      if (extracted.currency && (hasValidProductPrice(price, extracted.currency) || !currentItem?.price)) change.currency = extracted.currency;
      change.canonicalProductId = extracted.productId;
      change.variantId = extracted.variantId;
      if (Number.isFinite(price) && !currentItem?.priceManual) change.currencyAssumed = extracted.currencyAssumed;
      change.fieldSources = extracted.fieldSources;
      change.fieldConfidence = extracted.fieldConfidence;
      change.availability = availabilityFrom(extracted.availability, '', extracted.stockCount);
      change.availabilityVerified = Boolean(extracted.availabilityVerified);
      if (extracted.imageUrls?.length) change.imageOptions = extracted.imageUrls;
      if (extracted.colors?.length) { change.colorOptions = extracted.colors; if (!currentItem?.colorManual) change.color = extracted.colors[0]; }
      if (extracted.sizes?.length) { change.sizeOptions = extracted.sizes; if (!currentItem?.sizeManual) change.size = extracted.sizes[0]; }
      const checkedAt = new Date().toISOString();
      setBoardSystem((current) => ({
        ...current,
        items: current.items.map((item) => {
          if (item.id !== itemId || productLink(item.sourceUrl) !== productLink(url) || !stillCurrent()) return item;
          const history = Number.isFinite(price) && !extracted.priceStale
            ? [...(item.priceHistory ?? []), { checkedAt, price }].slice(-24)
            : item.priceHistory;
          const fieldSources = { ...(item.fieldSources ?? {}), ...(extracted.fieldSources ?? {}) };
          if (item.titleManual) fieldSources.title = 'user_edit';
          if (item.priceManual) { fieldSources.price = 'user_edit'; fieldSources.currency = 'user_edit'; }
          if (item.isUserImage) fieldSources.imageUrl = 'user_edit';
          const confidenceRank = (value?: string) => value === 'HIGH' ? 3 : value === 'MEDIUM' ? 2 : value === 'LOW' ? 1 : 0;
          const keepTitle = item.titleManual || Boolean(item.title && confidenceRank(item.fieldConfidence?.title) > confidenceRank(extracted.fieldConfidence?.title));
          const nextTitle = keepTitle ? item.title : extracted.title || item.title;
          if (keepTitle && item.fieldSources?.title) fieldSources.title = item.fieldSources.title;
          const titleConfidence = extracted.title ? extracted.fieldConfidence?.title : item.fieldConfidence?.title;
          const titleVerified = Boolean(item.titleManual || (nextTitle && fieldSources.title && fieldSources.title !== 'url_slug' && titleConfidence !== 'LOW'));
          const priceFresh = Boolean(item.priceManual && hasValidProductPrice(item.price, item.currency)
            || Number.isFinite(price) && price! > 0 && /^[A-Z]{3}$/.test((extracted.currency || '').toUpperCase()) && !extracted.priceStale);
          const updated: Item = { ...item, ...change, fieldSources,
            title: nextTitle,
            fieldConfidence: { ...item.fieldConfidence, ...extracted.fieldConfidence,
              ...(keepTitle && item.fieldConfidence?.title ? { title: item.fieldConfidence.title } : {}) },
            ...(item.brandManual ? { brand: item.brand } : {}),
            ...(item.colorManual ? { color: item.color } : {}),
            ...(item.sizeManual ? { size: item.size } : {}),
            ...(!item.isUserImage && (!background || !item.imageUrl || item.imageIsGuess) && extracted.imageUrl && !(item.brokenImages?.[extracted.imageUrl] && Date.now() - item.brokenImages[extracted.imageUrl] < 15 * 60_000)
              ? { imageUrl: extracted.imageUrl, imageIsGuess: Boolean(extracted.imageIsGuess) } : {}),
            resolutionStatus: titleVerified && priceFresh && (item.priceManual ? item.currency : extracted.currency || item.currency) ? 'RESOLVED'
              : titleVerified || item.imageUrl || extracted.imageUrl || priceFresh ? 'PARTIAL' : 'UNRESOLVED',
            ...(item.priceManual ? { price: item.price, currency: item.currency, currencyAssumed: item.currencyAssumed, priceInfo: item.priceInfo, priceStale: false, priceEstimated: item.priceEstimated, priceReference: item.priceReference, estimateLow: item.estimateLow, estimateHigh: item.estimateHigh } : {}),
            lastChecked: checkedAt, priceHistory: history };
          return { ...updated, fxSnapshot: item.currency === updated.currency ? item.fxSnapshot : undefined, autoPlaced: false };
        }),
      }));
    } catch (error) {
      // Preserve existing data but expose a recoverable error instead of silently pretending it imported.
      const importStatus = (error as { importStatus?: string } | null)?.importStatus ?? 'unavailable';
      if (stillCurrent()) setBoardSystem(current => {
        // A refused site leaves nothing behind, unless the person had already filled the product in.
        const refused = importStatus === 'blocked_site' && countsAsNewImport && current.items.find(item => item.id === itemId);
        if (refused && !refused.imageUrl && !refused.titleManual && !hasValidProductPrice(refused.price, refused.currency)) return { ...current,
          items: current.items.filter(item => item.id !== itemId),
          outfits: current.outfits.map(outfit => outfit.itemIds.includes(itemId) ? { ...outfit, itemIds: outfit.itemIds.filter(id => id !== itemId) } : outfit) };
        return { ...current, items: current.items.map(item => item.id === itemId ? { ...item, importStatus } : item) };
      });
      siteRefused = importStatus === 'blocked_site' && !background;
    } finally {
      if (countsAsNewImport) releaseExternalImport(url);
      if (stillCurrent()) setBoardSystem((current) => ({ ...current, items: current.items.map((item) => item.id === itemId && productLink(item.sourceUrl) === productLink(url) ? { ...item, isLoading: false } : item) }));
      if (stillCurrent()) importControllersRef.current.delete(itemId);
      if (!background) setProcessingLabel(null);
      if (siteRefused) {
        setProcessingLabel(SITE_REFUSED_MESSAGE);
        window.setTimeout(() => setProcessingLabel(current => current === SITE_REFUSED_MESSAGE ? null : current), 7000);
      }
    }
  };

  const updateItem = (id: string, change: Partial<Item>) => {
    const item=board.items.find(i=>i.id===id);
    if(item && (change.x!==undefined||change.y!==undefined||change.scale!==undefined)) {
      if(board.locked||item.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(id))) return;
      if(change.x===undefined||change.y===undefined) {
        const rect=itemRect(item), targetScale=change.scale??itemScale(item);
        const factor=targetScale/itemScale(item);
        const position=clampPosition({x:change.x??item.x,y:change.y??item.y},{width:rect.width*factor,height:rect.height*factor},pageRect());
        change={...change,...position};
      }
    }
    setBoard((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...change } : item)),
    }));
  };

  const openPlaceholder = (item: Item) => {
    if(item.locked||board.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(item.id))){announceCanvasAction('Unlock the product and its board before editing.');return;}
    setReplacingPlaceholderId(item.id);
    setPlaceholderDraft({ url: '', title: item.title, brand: item.brand || '',
      price: Number.isFinite(item.price) ? String(item.price) : '', currency: item.currency || userSettings.preferredCurrency, imageUrl: '' });
    setSelectedIds([item.id]);
    setActiveOutfitId(null);
    setItemMenu(null);
  };

  const replacePlaceholderWithUrl = () => {
    const id = replacingPlaceholderId;
    const url = normaliseProductUrl(placeholderDraft.url);
    if (!id || !url || isDirectImageUrl(url) || !allowNewExternalImport(url)) return;
    setBoard((current) => ({ ...current, items: current.items.map((item) => item.id === id && isTemplatePlaceholder(item)
      ? replaceTemplatePlaceholder(item, { title: sourceBrand(url) ? `${sourceBrand(url)} product` : 'Saved product',
        sourceUrl: url, retailer: sourceBrand(url), isLoading: true }) : item) }));
    setReplacingPlaceholderId(null);
    void hydrateItemFromUrl(id, url, true);
  };

  const replacePlaceholderManually = () => {
    const id = replacingPlaceholderId;
    const title = placeholderDraft.title.trim();
    if (!id || !title) return;
    const price = Number.parseFloat(placeholderDraft.price.replace(/,/g, ''));
    setBoard((current) => ({ ...current, items: current.items.map((item) => item.id === id && isTemplatePlaceholder(item)
      ? replaceTemplatePlaceholder(item, { title, brand: placeholderDraft.brand.trim(), imageUrl: placeholderDraft.imageUrl,
        isUserImage: Boolean(placeholderDraft.imageUrl), titleManual: true, brandManual: Boolean(placeholderDraft.brand.trim()),
        price: Number.isFinite(price) ? price : null, priceManual: Number.isFinite(price), currency: placeholderDraft.currency }) : item) }));
    setReplacingPlaceholderId(null);
  };


  const updateItemPresentation = (item: Item, change: ItemPresentation) => {
    updateItem(item.id, { presentation: { ...item.presentation, ...change } });
  };

  const toggleBought = (item: Item) => {
    updateItem(item.id, { bought: !item.bought });
  };

  const openExternalProduct = (item: Item) => {
    const url = productLink(item.sourceUrl);
    if (!url) return;
    if (userSettings.skipExternalLinkConfirmation) {
      openStore(url);
      return;
    }
    setNeverAskExternalLink(false);
    setExternalLinkItemId(item.id);
  };

  const findVisualMatches = async (item: Item | null) => {
    if (item === null) return;
    setMatchPicker({ itemId: item.id, status: 'loading', matches: [], message: 'Looking for visual matches…' });
    try {
      const searchImage = item.imageUrl.startsWith('data:image/') ? await makeSearchImage(item.imageUrl) : '';
      const response = await fetch('/api/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(searchImage ? { imageDataUrl: searchImage } : { imageUrl: item.imageUrl }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMatchPicker({ itemId: item.id, status: 'error', matches: [], message: result.error ?? 'Visual search could not find a match.' });
        return;
      }
      const matches = Array.isArray(result.matches) ? result.matches : [];
      setMatchPicker({ itemId: item.id, status: 'ready', matches, message: matches.length ? 'Choose the closest product.' : 'No close product matches were returned.' });
    } catch {
      setMatchPicker({ itemId: item.id, status: 'error', matches: [], message: 'Visual search is unavailable right now.' });
    }
  };

  const beginImageSearch = () => {
    if (!imageIntentPicker?.pieces.length) return;
    const source = board.items.find((item) => item.id === imageIntentPicker.itemId);
    if (!source?.imageUrl) return;
    const review: PieceSearchReview = {
      sourceItemId: source.id,
      sourceImageUrl: source.imageUrl,
      pieces: imageIntentPicker.pieces,
      index: 0,
      createdIds: [],
      status: 'loading',
      matches: [],
      message: 'Zooming in on ' + imageIntentPicker.pieces[0] + '…',
    };
    setImageIntentPicker(null);
    setPieceSearchReview(review);
    void loadPieceMatches(review.sourceItemId, review.pieces[0], review.sourceImageUrl);
  };

  const openCropAdjustment = () => {
    setPieceSearchReview((current) => current ? {
      ...current,
      adjustingCrop: true,
      crop: current.crop ?? defaultCropForPiece(current.pieces[current.index]),
    } : null);
  };

  const cropPointerPosition = (event: React.PointerEvent<HTMLElement>): PointerPosition => {
    const rectangle = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rectangle.left) / rectangle.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rectangle.top) / rectangle.height)),
    };
  };

  const startCropDraw = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = cropPointerPosition(event);
    cropDrawRef.current = start;
    setPieceSearchReview((current) => current ? { ...current, crop: { x: start.x, y: start.y, width: 0.01, height: 0.01 } } : null);
  };

  const moveCropDraw = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = cropDrawRef.current;
    if (!start) return;
    const currentPosition = cropPointerPosition(event);
    setPieceSearchReview((current) => current ? {
      ...current,
      crop: {
        x: Math.min(start.x, currentPosition.x),
        y: Math.min(start.y, currentPosition.y),
        width: Math.max(0.01, Math.abs(currentPosition.x - start.x)),
        height: Math.max(0.01, Math.abs(currentPosition.y - start.y)),
      },
    } : null);
  };

  const endCropDraw = (event: React.PointerEvent<HTMLDivElement>) => {
    if (cropDrawRef.current) event.currentTarget.releasePointerCapture(event.pointerId);
    cropDrawRef.current = null;
  };

  const searchAdjustedCrop = () => {
    if (!pieceSearchReview?.crop) return;
    const piece = pieceSearchReview.pieces[pieceSearchReview.index];
    setPieceSearchReview((current) => current ? { ...current, adjustingCrop: false } : null);
    void loadPieceMatches(pieceSearchReview.sourceItemId, piece, pieceSearchReview.sourceImageUrl, pieceSearchReview.crop);
  };

  const enrichPiecePrices = async (sourceItemId: string, reviewIndex: number, matches: VisualMatch[]) => {
    const pending = matches.filter((match) => !Number.isFinite(Number.parseFloat(match.price.replace(/[^0-9.]/g, '')))).slice(0, 10);
    let cursor = 0;
    const checkNext = async (): Promise<void> => {
      const match = pending[cursor];
      cursor += 1;
      if (!match) return;
      let update: Partial<VisualMatch> = { priceStatus: 'unavailable' };
      try {
        const response = await fetch('/api/extract-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...quietHeader(), ...await accountRef.current?.authHeader() },
          body: JSON.stringify({ url: match.link }),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.ok) {
          const product: { price?: string; currency?: string; priceEstimated?: boolean } = await response.json();
          const found = Number.parseFloat(product.price ?? '');
          if (Number.isFinite(found)) update = { price: String(found), currency: product.currency, priceEstimated: product.priceEstimated ?? false, priceStatus: 'ready' };
        }
      } catch {
        // The brand estimate below is still useful when a retailer blocks us.
      }
      if (update.priceStatus === 'unavailable') {
        const estimate = brandPriceEstimate(match.title, match.source, match.link);
        if (estimate !== null) update = { price: String(estimate), currency: userSettings.preferredCurrency, priceEstimated: true, priceStatus: 'ready' };
      }
      setPieceSearchReview((current) => current && current.sourceItemId === sourceItemId && current.index === reviewIndex ? {
        ...current,
        matches: current.matches.map((candidate) => candidate.link === match.link ? { ...candidate, ...update } : candidate),
      } : current);
      await checkNext();
    };
    await Promise.allSettled([checkNext(), checkNext()]);
  };

  const loadPieceMatches = async (sourceItemId: string, piece: string, originalImageUrl?: string, selectedCrop?: ImageCrop) => {
    const source = board.items.find((item) => item.id === sourceItemId);
    const sourceImage = originalImageUrl || pieceSearchReview?.sourceImageUrl || source?.imageUrl;
    if (!sourceImage) return;
    setPieceSearchReview((current) => current ? { ...current, status: 'loading', matches: [], adjustingCrop: false, message: 'Looking for ' + piece + '…' } : null);
    try {
      const searchImage = await makePieceSearchImage(sourceImage, piece, selectedCrop);
      setPieceSearchReview((current) => current ? { ...current, searchImageUrl: searchImage, message: `Searching the zoomed ${piece.toLowerCase()} area…` } : null);
      const response = await fetch('/api/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: searchImage, piece }),
      });
      const result = await response.json();
      const matches: VisualMatch[] = response.ok && Array.isArray(result.matches) ? result.matches.map((match: VisualMatch) => ({
        ...match,
        priceStatus: Number.isFinite(Number.parseFloat(match.price.replace(/[^0-9.]/g, ''))) ? 'ready' : 'checking',
      })) : [];
      const matchKind = result.matchKind === 'original' ? 'original' : 'alternatives';
      const reviewIndex = pieceSearchReview?.pieces.indexOf(piece) ?? 0;
      setPieceSearchReview((current) => current ? {
        ...current,
        status: matches.length ? 'ready' : 'error',
        matches,
        matchKind,
        message: matches.length
          ? matchKind === 'original'
            ? `These shopping listings may be the original ${piece.toLowerCase()}. They are ranked by visual similarity; select the correct one.`
            : `Cura could not find a purchasable original. These ${piece.toLowerCase()} alternatives are ranked by color, pattern, silhouette, and visible texture.`
          : ('No purchasable original or close shopping alternative was found for this ' + piece + '.'),
      } : null);
      if (matches.length) void enrichPiecePrices(sourceItemId, reviewIndex, matches);
    } catch {
      setPieceSearchReview((current) => current ? { ...current, status: 'error', matches: [], message: 'Visual search is unavailable right now.' } : null);
    }
  };

  const choosePieceMatch = (match: VisualMatch | null) => {
    if (!pieceSearchReview) return;
    if (match && !allowNewExternalImport(match.link)) return;
    const source = board.items.find((item) => item.id === pieceSearchReview.sourceItemId);
    if (!source) return;
    const piece = pieceSearchReview.pieces[pieceSearchReview.index];
    const parsedPrice = Number.parseFloat(match?.price.replace(/[^0-9.]/g, '') ?? '');
    const itemId = crypto.randomUUID();
    const change: Partial<Item> = {
      title: match?.title || piece,
      brand: '',
      retailer: normalizeRetailerDisplay(match?.source),
      sourceUrl: match?.link || '',
      price: Number.isFinite(parsedPrice) ? parsedPrice : match ? null : estimatedPiecePrice(piece),
      priceEstimated: match ? Boolean(match.priceEstimated) : true,
      currency: match?.currency || userSettings.preferredCurrency || 'USD',
      notes: match ? 'Found while looking for ' + piece + '.' : 'No exact match found. Added as ' + piece + '.',
      unsure: !match,
      imageUrl: pieceSearchReview.searchImageUrl || pieceSearchReview.sourceImageUrl,
    };

    const copy: Item = {
      ...source,
      ...change,
      id: itemId,
      x: source.x + (pieceSearchReview.index + 1) * 36,
      y: source.y + (pieceSearchReview.index + 1) * 28,
      locked: false,
      isUserImage: false,
      createdAt: new Date().toISOString(),
    };
    setBoard((current) => ({ ...current, items: [...current.items, copy] }));
    if (match) void hydrateItemFromUrl(itemId, match.link, true);
    const createdIds = [...pieceSearchReview.createdIds, itemId];
    const nextIndex = pieceSearchReview.index + 1;
    if (nextIndex >= pieceSearchReview.pieces.length) {
      setBoard((current) => ({
        items: current.items.filter((item) => item.id !== pieceSearchReview.sourceItemId),
        outfits: current.outfits.map((outfit) => ({ ...outfit, itemIds: outfit.itemIds.filter((id) => id !== pieceSearchReview.sourceItemId) })),
      }));
      setSelectedIds(createdIds);
      setPieceSearchReview(null);
      return;
    }
    const nextPiece = pieceSearchReview.pieces[nextIndex];
    setPieceSearchReview({ ...pieceSearchReview, index: nextIndex, createdIds, status: 'loading', matches: [], matchKind: undefined, crop: undefined, adjustingCrop: false, searchImageUrl: undefined, message: 'Looking for ' + nextPiece + '…' });
    void loadPieceMatches(source.id, nextPiece, pieceSearchReview.sourceImageUrl);
  };

  const chooseVisualMatch = (itemId: string, match: VisualMatch) => {
    if (!allowNewExternalImport(match.link)) return;
    const number = Number.parseFloat(match.price.replace(/[^0-9.]/g, ''));
    updateItem(itemId, {
      title: match.title,
      brand: '',
      retailer: normalizeRetailerDisplay(match.source),
      sourceUrl: match.link,
      price: Number.isFinite(number) ? number : null,
      priceEstimated: false,
      unsure: false,
    });
    setMatchPicker(null);
    setSelectedIds([itemId]);
    void hydrateItemFromUrl(itemId, match.link, true);
  };

  function removeItem(id: string) {
    if (!editingMode) return;
    importAttemptsRef.current.delete(id);importControllersRef.current.get(id)?.abort();importControllersRef.current.delete(id);
    setBoard((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== id),
      outfits: current.outfits.flatMap((outfit) => {
        const itemIds = outfit.itemIds.filter((itemId) => itemId !== id);
        return outfit.itemIds.includes(id) && itemIds.length === 0 && !outfit.preserveWhenEmpty ? [] : [{ ...outfit, itemIds }];
      }),
      sections: current.sections?.map((section) => ({ ...section, itemIds: section.itemIds.filter((itemId) => itemId !== id) })),
    }));
    setSelectedIds((current) => current.filter((itemId) => itemId !== id));
    if (itemDetailsOpenId === id) setItemDetailsOpenId(null);
    if (alternativeItemId === id) setAlternativeItemId(null);
  }

  function copySelection(ids: string[], cut = false) {
    const items = board.items.filter(i=>ids.includes(i.id));
    if (!items.length) return;
    if (cut && (board.locked || items.some(i=>i.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(i.id))))) { announceCanvasAction('Unlock the product and its board before cutting.'); return; }
    setClipboard({items:structuredClone(items),rects:items.map(itemRect),cut});
    setItemMenu(null); setSelectionMenu(null);
    announceCanvasAction(cut?'Cut pending. Paste to move products, or press Escape to cancel.':'Products copied.');
  }
  function applyClipboard(anchor: PointerPosition, targetBoardId = '') {
    if (!clipboard || board.locked || !editingMode) return false;
    let items=clipboard.items;
    if(clipboard.cut) {
      items=board.items.filter(i=>clipboard.items.some(c=>c.id===i.id));
      if(items.length!==clipboard.items.length||items.some(i=>i.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(i.id)))) { setClipboard(null);announceCanvasAction('Cut cancelled: product changed or was removed.');return false; }
    }
    const target=board.outfits.find(o=>o.id===targetBoardId);
    if(target?.locked)return false;
    const area=target?getOutfitBounds(target,board.items,layoutHeights):null;
    const bounds=area?{x:area.left,y:area.top,width:area.width,height:area.height}:pageRect();
    const copies=pasteCopies(items,clipboard.cut?items.map(itemRect):clipboard.rects,anchor,bounds,clipboard.cut);
    if(!copies){announceCanvasAction('Not enough room. Make more space or choose another destination.');return false;}
    const ids=items.map(i=>i.id), nextIds=copies.map(i=>i.id);
    setBoard(cur=>({...cur,items:[...cur.items.filter(i=>!clipboard.cut||!ids.includes(i.id)),...copies],
      outfits:cur.outfits.flatMap(o=>{
        const remaining=clipboard.cut?o.itemIds.filter(id=>!ids.includes(id)):o.itemIds;
        const itemIds=o.id===targetBoardId?[...new Set([...remaining,...nextIds])]:remaining;
        return !itemIds.length&&o.itemIds.length&&!o.preserveWhenEmpty?[]:[{...o,itemIds}];
      })}));
    if(clipboard.cut)setClipboard(null);
    setSelectedIds(nextIds);setQuickAdd(null);setItemMenu(null);setSelectionMenu(null);
    announceCanvasAction('Products pasted.');return true;
  }
  const duplicateItems = (ids:string[]) => {
    if(board.locked || !editingMode)return;
    const items=board.items.filter(i=>ids.includes(i.id));
    const rects=items.map(itemRect), bounds=union(rects);
    if(!bounds)return;
    const copies=pasteCopies(items,rects,{x:bounds.x+28,y:bounds.y+28},pageRect());
    if(!copies){announceCanvasAction('Not enough room to duplicate.');return;}
    setBoard(current=>({...current,items: [...current.items, ...copies]}));
    setSelectedIds(copies.map(i=>i.id));setItemMenu(null);setSelectionMenu(null);
  };
  const duplicateItem = (item: Item) => duplicateItems([item.id]);
  const duplicateSelected = () => duplicateItems(selectedIds);
  const duplicateBoard = (outfit:Outfit) => {
    if(!editingMode||board.locked)return;
    const bounds=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!bounds)return;
    const frame={x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
    const occupied=[...boardFrames().map(b=>b.rect),...board.items.filter(i=>!board.outfits.some(o=>o.itemIds.includes(i.id))).map(itemRect),...(board.sections??[]).map(section=>({x:section.x,y:section.y,width:section.width,height:section.height}))];
    const result=duplicateBoardLayout(outfit,board.items,frame,occupied,pageRect(),MAX_CANVAS_SIZE);
    if(!result){showCanvasNotice('Not enough room to duplicate this board. Make more space and try again.');return;}
    setBoard(current=>({...current,items:[...current.items,...result.items],outfits:[...current.outfits,result.outfit]}));
    setBoardMenu(null);setItemMenu(null);setSelectionMenu(null);setActiveOutfitId(null);
    setCanvasSelection({itemIds:[],boardIds:[result.outfit.id],sectionIds:[]});
    showCanvasNotice('Board duplicated.');
    revealBoard(result.outfit.id);
  };

  const updateSelectedPresentation = (preset: ItemPresentation['preset']) => {
    const selected = new Set(selectedIds);
    setBoard((current) => ({
      ...current,
      items: current.items.map((item) => selected.has(item.id)
        ? { ...item, presentation: { ...item.presentation, preset } }
        : item),
    }));
  };

  const performDeletion = (itemIds: string[], outfitId?: string) => {
    const ids = new Set(itemIds);
    for (const id of ids) { importAttemptsRef.current.delete(id); importControllersRef.current.get(id)?.abort(); importControllersRef.current.delete(id); }
    setBoard((current) => {
      return {
        ...current,
        items: current.items.filter((item) => !ids.has(item.id)),
        outfits: current.outfits.flatMap((candidate) => candidate.id === outfitId
          ? []
          : [{ ...candidate, itemIds: candidate.itemIds.filter((itemId) => !ids.has(itemId)) }]),
        sections: current.sections?.map((section) => ({ ...section,
          boardIds: section.boardIds.filter((id) => id !== outfitId), itemIds: section.itemIds.filter((id) => !ids.has(id)) })),
      };
    });
    setSelectedIds([]);
    setActiveOutfitId(null);
    if (outfitId) setSelectedBoardIds((current) => current.filter((id) => id !== outfitId));
    setBoardMenu(null);
    setSelectionMenu(null);
    setDeletionRequest(null);
    announceCanvasAction(`${itemIds.length} ${itemIds.length === 1 ? 'product' : 'products'} deleted.`);
  };

  const requestDeletion = (itemIds: string[], outfitId?: string) => {
    if (!editingMode) return;
    if (outfitId ? userSettings.skipBoardDeleteConfirmation : itemIds.length <= 1 || userSettings.skipBulkDeleteConfirmation) {
      performDeletion(itemIds, outfitId);
      return;
    }
    setNeverAskBulkDelete(false);
    setDeletionRequest({ itemIds, outfitId });
  };

  const deleteBoardAndContents = (outfitId: string) => {
    const outfit = board.outfits.find((candidate) => candidate.id === outfitId);
    if (!outfit || !editingMode) return;
    if (userSettings.skipBoardDeleteConfirmation) {
      performDeletion(outfit.itemIds, outfitId);
      return;
    }
    setNeverAskBulkDelete(false);
    setDeletionRequest({ itemIds: [...outfit.itemIds], outfitId });
  };

  const selectBoard = (boardId: string, additive = false, keepBulkSelectionOpen = false) => {
    if (!editingMode) return;
    setQuickAdd(null); setItemMenu(null); setBoardMenu(null); setSelectionMenu(null); setTextMenu(null); setItemDetailsOpenId(null);
    const toggling = additive || multiSelectMode;
    const boardIds = toggling
      ? toggleBoardSelection(canvasSelection.boardIds, boardId, board.outfits.map((outfit) => outfit.id))
      : [boardId];
    const childIds = new Set(board.outfits.filter((outfit) => boardIds.includes(outfit.id)).flatMap((outfit) => outfit.itemIds));
    setCanvasSelection((current) => normalizeCanvasSelection({
      itemIds: toggling ? current.itemIds.filter((id) => !childIds.has(id)) : [],
      boardIds,
      sectionIds: [],
    }, board.outfits.flatMap((outfit) => {
      const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
      return bounds ? [{ id: outfit.id, left: bounds.left, top: bounds.top, right: bounds.left + bounds.width,
        bottom: bounds.top + bounds.height, itemIds: outfit.itemIds }] : [];
    })));
    if (!keepBulkSelectionOpen) setBoardSelectionOpen(false);
    setActiveOutfitId(null);
    setActiveSectionId(null);
    setRenamingOutfitId(null);
    setRenamingSectionId(null);
    setSectionMobileEditorId(null);
    setSectionStyleOpenId(null);
    setSelectedBoardElement(null);
  };

  const selectAllBoards = () => {
    const boardIds = board.outfits.map((outfit) => outfit.id);
    setCanvasSelection({ itemIds: [], boardIds, sectionIds: [] });
    setBoardSelectionOpen(true);
    setActiveOutfitId(null);
    setActiveSectionId(null);
  };

  const deleteSelectedBoardContainers = () => {
    if (!validSelectedBoardIds.length) return;
    const count = validSelectedBoardIds.length;
    setBoard((current) => dissolveBoardsPreservingItems(current, validSelectedBoardIds));
    setSelectedBoardIds([]);
    setBoardSelectionOpen(false);
    setActiveOutfitId(null);
    setBoardMenu(null);
    setBudgetEditorId(null);
    announceCanvasAction(`${count} ${count === 1 ? 'board' : 'boards'} deleted; products preserved.`);
  };

  const requestDeleteSelectedBoardsAndContents = () => {
    const boardIds = [...validSelectedBoardIds];
    if (!boardIds.length || !editingMode) return;
    if (boardIds.length === 1 && !selectedIds.length) { deleteBoardAndContents(boardIds[0]); return; }
    const request = { itemIds: [...selectedIds], boardIds };
    if (userSettings.skipBoardDeleteConfirmation) { deleteBoardsAndSelectedProducts(request); return; }
    setNeverAskBulkDelete(false);
    setDeletionRequest(request);
  };

  const requestDeleteCanvasSelection = () => {
    if (!editingMode) return;
    if (validSelectedBoardIds.length) { requestDeleteSelectedBoardsAndContents(); return; }
    deleteMultiple();
  };

  const deleteBoardsKeepProducts = (request: DeletionRequest) => {
    const boardIds = request.boardIds ?? [];
    const preservedCount = new Set(board.outfits.filter((outfit) => boardIds.includes(outfit.id)).flatMap((outfit) => outfit.itemIds)).size;
    setBoard((current) => dissolveBoardsPreservingItems(current, boardIds));
    if (request.itemIds.length) performDeletion(request.itemIds);
    else {
      setCanvasSelection(emptyCanvasSelection());
      setBoardSelectionOpen(false);
      setDeletionRequest(null);
    }
    const separateDeletion = request.itemIds.length ? ` ${request.itemIds.length} separately selected ${request.itemIds.length === 1 ? 'product' : 'products'} deleted.` : '';
    announceCanvasAction(`${boardIds.length} ${boardIds.length === 1 ? 'board' : 'boards'} deleted; ${preservedCount} ${preservedCount === 1 ? 'product' : 'products'} preserved.${separateDeletion}`);
  };

  const deleteBoardsAndSelectedProducts = (request: DeletionRequest) => {
    const boardIds = request.boardIds ?? [];
    performDeleteSelectedBoardsAndContents(boardIds);
    if (request.itemIds.length) performDeletion(request.itemIds);
  };

  const performDeleteSelectedBoardsAndContents = (boardIds: string[]) => {
    const productCount = new Set(board.outfits.filter((outfit) => boardIds.includes(outfit.id)).flatMap((outfit) => outfit.itemIds)).size;
    for (const id of board.outfits.filter(o=>boardIds.includes(o.id)).flatMap(o=>o.itemIds)) { importAttemptsRef.current.delete(id); importControllersRef.current.get(id)?.abort(); importControllersRef.current.delete(id); }
    setBoard((current) => deleteBoardsAndContents(current, boardIds));
    setSelectedIds([]);
    setSelectedBoardIds([]);
    setBoardSelectionOpen(false);
    setActiveOutfitId(null);
    setBoardMenu(null);
    setBudgetEditorId(null);
    setDeletionRequest(null);
    announceCanvasAction(`${boardIds.length} ${boardIds.length === 1 ? 'board' : 'boards'} and ${productCount} ${productCount === 1 ? 'product' : 'products'} deleted.`);
  };

  const dissolveBoard = (outfitId: string) => {
    setBoard((current) => dissolveBoardsPreservingItems(current, [outfitId]));
    if (activeOutfitId === outfitId) setActiveOutfitId(null);
    setSelectedBoardIds((current) => current.filter((id) => id !== outfitId));
    setBoardMenu(null);
    setItemMenu(null);
    announceCanvasAction('Board deleted; products preserved.');
  };

  /** Everywhere something can go: the page, and whatever else of the canvas can be seen. */
  function pageRect(): Rect {
    const area = cameraAreaRef.current, view = viewportRef.current;
    return workArea(board.canvasSize ?? DEFAULT_CANVAS_SIZE, area && { x: (area.x - view.x) / view.zoom, y: (area.y - view.y) / view.zoom, width: area.width / view.zoom, height: area.height / view.zoom }, canvasContentRef.current, MAX_CANVAS_SIZE);
  }
  /** Everything the canvas could ever grow into, for when the part in use is full. */
  function wholeCanvasRect(): Rect {
    const now = pageRect();
    return workArea(board.canvasSize ?? DEFAULT_CANVAS_SIZE, { ...now, width: MAX_CANVAS_SIZE.width, height: MAX_CANVAS_SIZE.height }, canvasContentRef.current, MAX_CANVAS_SIZE);
  }
  /** What moves as one piece when the canvas makes room: boards, sections and loose products. */
  function canvasUnits(source: Board): Unit[] {
    const inBoards = new Set(source.outfits.flatMap(outfit => outfit.itemIds));
    return [
      ...source.outfits.flatMap(outfit => { const b = getOutfitBounds(outfit, source.items, layoutHeights); return b ? [{ id: boardUnit(outfit.id), rect: { x: b.left, y: b.top, width: b.width, height: b.height } }] : []; }),
      ...(source.sections ?? []).map(section => ({ id: sectionUnit(section.id), rect: { x: section.x, y: section.y, width: section.width, height: section.height } })),
      ...source.items.filter(item => !inBoards.has(item.id)).map(item => ({ id: itemUnit(item.id), loose: true, rect: { x: item.x, y: item.y, width: itemCardWidth(item) * itemScale(item), height: itemHeight(item, layoutHeights) } })),
    ];
  }
  const groupsOf = (source: Board) => (source.sections ?? []).map(section => [sectionUnit(section.id), ...section.boardIds.map(boardUnit), ...section.itemIds.map(itemUnit)]);
  /** After every change: a board that was added to moves its neighbours aside, and the page grows to hold anything past its edge. */
  function growToHold(next: Board, before: Board): Board {
    let saved = next;
    const earlier = new Map(before.outfits.map(outfit => [outfit.id, outfit.itemIds.length]));
    for (const { id, itemIds } of next.outfits) {
      if (itemIds.length <= (earlier.get(id) ?? Infinity)) continue;
      const was = canvasUnits(before).find(unit => unit.id === boardUnit(id));
      if (was) saved = moveUnits(saved, makeWay(canvasUnits(saved), was.id, was.rect, groupsOf(saved), new Set(saved.outfits.filter(outfit => outfit.locked).map(outfit => boardUnit(outfit.id)))));
    }
    const size = saved.canvasSize ?? DEFAULT_CANVAS_SIZE, page = growPage(size, union(canvasUnits(saved).map(unit => unit.rect)), MAX_CANVAS_SIZE);
    return page === size ? saved : { ...saved, canvasSize: page };
  }
  function itemRect(item: Item): Rect {
    const outfit = board.outfits.find(candidate => candidate.itemIds.includes(item.id));
    return { x: item.x, y: item.y, width: itemCardWidth(item, outfit) * itemScale(item), height: itemHeight(item, layoutHeights, outfit) };
  }
  function boardFrames(){
    return [...board.outfits].sort((a,b)=>Number(Boolean(b.presentation?.layeredTemplate))-Number(Boolean(a.presentation?.layeredTemplate))).flatMap(outfit=>{
      const b=getOutfitBounds(outfit,board.items,layoutHeights);
      return b?[{id:outfit.id,locked:outfit.locked,rect:{x:b.left,y:b.top,width:b.width,height:b.height}}]:[];
    });
  }
  const stableCardSize=(item:Item)=>{
    const parent=board.outfits.find(o=>o.itemIds.includes(item.id));
    return item.cardSize??{width:itemCardWidth(item,parent),imageHeight:itemArtworkHeight(item,parent)};
  };
  const groupedItemRect = (item: Item, destination?: Outfit): Rect => {
    const existing = board.outfits.find(o => o.itemIds.includes(item.id));
    const measured = itemRect(item);
    const meta = Math.max(0, measured.height - itemArtworkHeight(item, existing) * itemScale(item));
    return { x: item.x, y: item.y, width: itemCardWidth(item, destination) * itemScale(item), height: item.cardSize?.height!==undefined?item.cardSize.height*itemScale(item):itemArtworkHeight(item, destination) * itemScale(item) + meta };
  };
  const fitGroupMembers = (members: Item[], destination: Outfit) => {
    const page = pageRect();
    const result = members.map(item => {
      const rect = groupedItemRect(item, destination);
      const locked = item.locked || board.outfits.some(outfit => outfit.locked && outfit.itemIds.includes(item.id));
      if (!locked && !contains(page, rect)) Object.assign(rect, clampPosition(rect, rect, page));
      return { id: item.id, rect, locked };
    });
    // Reserve title and total space where possible without moving any locked card.
    const combined = union(result.map(entry => entry.rect));
    if (combined && result.every(entry => !entry.locked) && combined.y < page.y + 145) {
      const shift = Math.min(page.y + 145 - combined.y, page.y + page.height - combined.y - combined.height);
      if (shift > 0) result.forEach(entry => { entry.rect.y += shift; });
    }
    return result.every(entry => contains(page, entry.rect)) ? result : null;
  };
  const addToBoard = (itemId: string, outfitId: string, _keepPosition = false) => moveSelectedToBoard(outfitId, [itemId]);

  const moveSelectedToBoard = (outfitId: string, itemIds = selectedIds, proposed?:ReadonlyMap<string,PointerPosition>):boolean => {
    if (!editingMode || board.locked || !itemIds.length) return false;
    const destination = board.outfits.find(o => o.id === outfitId);
    if (!destination) return false;
    if(destination.locked){showCanvasNotice('Unlock the destination board before moving products into it.');return false;}
    const bounds = getOutfitBounds(destination, board.items, layoutHeights);
    if (!bounds) return false;
    const frame = { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height };
    const incoming = board.items.filter(i => itemIds.includes(i.id) && (proposed?.has(i.id)||!destination.itemIds.includes(i.id)));
    if (!incoming.length) return false;
    const moving = new Set(incoming.map(i=>i.id));
    const occupied = bounds.members.filter(i=>!moving.has(i.id)).map(i=>groupedItemRect(i,destination));
    const positions = new Map<string,Rect>();
    let next = frame;
    const header = boardHeaderLayout(destination,frame,layoutHeights[`header:${destination.id}`])?.inset??Math.max(92,(layoutHeights[`header:${destination.id}`]??68)+24);
    for (const item of [...incoming].sort((a,b)=>Number(Boolean(b.locked))-Number(Boolean(a.locked)))) {
      const sourceLocked = board.outfits.some(o=>o.locked&&o.itemIds.includes(item.id));
      if (sourceLocked) { showCanvasNotice('Unlock the source board before moving its products.'); return false; }
      const anchor=proposed?.get(item.id);
      const desired={...groupedItemRect({...item,cardSize:stableCardSize(item)},destination),...anchor};
      // An intentional rearrangement on the same board may preserve freeform overlap.
      if(anchor&&destination.itemIds.includes(item.id)&&contains(frame,desired)&&desired.y>=frame.y+header) {
        positions.set(item.id,desired);occupied.push(desired);continue;
      }
      const placement = placeBoardCard(next, desired, wholeCanvasRect(), occupied, {header,locked:item.locked,fixedFrame:destination.presentation?.layeredTemplate||destination.presentation?.visualTemplate});
      if (!placement || (boardHeaderLayout(destination,frame) && placement.card.y<frame.y+header-0.001)) { showCanvasNotice('No room below the board title. Resize the board or make space.'); return false; }
      next = placement.frame; positions.set(item.id,placement.card); occupied.push(placement.card);
    }
    const frozen = board.outfits.map(o=>{
      if(o.id===outfitId||!o.itemIds.some(id=>moving.has(id)))return o;
      const b=getOutfitBounds(o,board.items,layoutHeights);
      return b?{...o,customLeft:b.left,customTop:b.top,customWidth:b.width,customHeight:b.height,preserveWhenEmpty:true}:o;
    });
    setBoard(current => ({ ...current, items:current.items.map(i=>{
      const position=positions.get(i.id); return position?{...i,x:position.x,y:position.y,cardSize:stableCardSize(i),autoPlaced:false}:i;
    }), outfits: moveItemsBetweenBoards(frozen, outfitId, [...moving]).map(o => o.id === outfitId ? {
      ...o, customLeft: next.x, customTop: next.y, customWidth: next.width, customHeight: next.height, preserveWhenEmpty:true, fitGroupedContents: !o.presentation?.layeredTemplate && !o.presentation?.visualTemplate,
    } : o) }));
    setSelectionMenu(null); setItemMenu(null);
    announceCanvasAction(contains(frame,next)?'Products placed in board.':'Products added; board expanded only as needed.');
    return true;
  };

  // Whole-board translation is an explicit parent operation, just like parent resize.
  // Child locks protect individual edits, not the parent-relative positions.
  const boardMoveSnapshot = (outfit: Outfit, frame: Rect) => captureBoardMove(outfit, frame,
    board.items.filter(item => outfit.itemIds.includes(item.id)).map(item => ({id:item.id,rect:itemRect(item)})));
  const commitParentMove = (snapshot: BoardMoveSnapshot, delta: PointerPosition) => {
    if (!editingMode || devViewRef.current === 'visitor') return;
    dispatchHistory({type:'edit',group:historyGroup.current,update:current=>applyBoardMove(current,snapshot,delta,pageRect()),unitsOf:canvasUnits,finish:growToHold});
  };
  const nudgeBoard = (outfitId: string, dx: number, dy: number) => {
    const outfit = board.outfits.find(o=>o.id===outfitId);
    if (!outfit || outfit.locked || board.locked) return;
    const b = getOutfitBounds(outfit,board.items,layoutHeights); if (!b) return;
    commitParentMove(boardMoveSnapshot(outfit,{x:b.left,y:b.top,width:b.width,height:b.height}),{x:dx,y:dy});
  };

  const resizeBoardByKey = (outfit:Outfit, key:string, step:number) => {
    if(outfit.locked||board.locked)return;
    const bounds=getOutfitBounds(outfit,board.items,layoutHeights); if(!bounds)return;
    const rect={x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
    const snapshot=boardResizeSnapshot(outfit,rect);
    const next=resizeBoardFrame(snapshot,key==='ArrowLeft'||key==='ArrowRight'?'e':'s',{x:key==='ArrowRight'?step:key==='ArrowLeft'?-step:0,y:key==='ArrowDown'?step:key==='ArrowUp'?-step:0},pageRect());
    commitParentResize(snapshot,next);
  };

  const removeFromCurrentBoard = (itemId: string) => {
    removeItemsFromBoards([itemId]);
    setItemMenu(null);
  };

  const removeItemsFromBoards = (itemIdsToRemove: string[],proposed?:ReadonlyMap<string,PointerPosition>):boolean => {
    if(board.locked||!editingMode)return false;
    const cards=board.items.filter(i=>itemIdsToRemove.includes(i.id)&&(proposed?.has(i.id)||board.outfits.some(o=>o.itemIds.includes(i.id))));
    if(!cards.length)return false;
    if(cards.some(i=>i.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(i.id)))){showCanvasNotice('Unlock the selected products and their board first.');return false;}
    const removing = new Set(cards.map(i=>i.id));
    const frames=boardFrames();
    const desired=cards.map(i=>({id:i.id,rect:{...groupedItemRect({...i,cardSize:stableCardSize(i)}),...proposed?.get(i.id)}}));
    // For a menu removal, prefer a free area beside the source; for a drag, use its real release position.
    const obstacles=[...frames.map(f=>f.rect),...(!proposed?board.items.filter(i=>!removing.has(i.id)&&!board.outfits.some(o=>o.itemIds.includes(i.id))).map(itemRect):[])];
    const positions=outsideBoardPositions(desired,pageRect(),obstacles)??outsideBoardPositions(desired,wholeCanvasRect(),obstacles);
    if(!positions){showCanvasNotice('No free space outside the boards. Make more space and try again.');return false;}
    setBoard((current) => ({
      ...current,
      items: current.items.map(i=>{const position=positions.get(i.id);return position?{...i,...position,cardSize:stableCardSize(i),autoPlaced:false}:i;}),
      outfits: current.outfits.map((outfit) => {
        if(!outfit.itemIds.some(id=>removing.has(id)))return outfit;
        const original=frames.find(f=>f.id===outfit.id)?.rect;
        const itemIds = outfit.itemIds.filter(id=>!removing.has(id));
        return {...outfit,itemIds,preserveWhenEmpty:true,...(original?{customLeft:original.x,customTop:original.y,customWidth:original.width,customHeight:original.height}:{})};
      }),
    }));
    announceCanvasAction('Products placed on the free canvas.');
    return true;
  };

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const target = event.target;
      if (event.defaultPrevented || blockCanvasShortcut(target, document.activeElement, Boolean(renamingOutfitId||renamingSectionId||inlineTextEdit)) || (target instanceof Element && target.closest('.quick-add'))) return;
      if (!editingMode || board.locked) return;
      const position = clientToBoard(window.innerWidth / 2, window.innerHeight / 2);
      const text = [event.clipboardData?.getData('text/uri-list'), event.clipboardData?.getData('text/plain')].filter(Boolean).join('\n');
      const urls = pastedUrls(text).filter((url) => !isDirectImageUrl(url));
      if (urls.length) {
        event.preventDefault();
        const occupied = board.items.map(itemRect);
        urls.forEach(url => addLink(url, position, activeOutfitId ?? '', 1, occupied));
      }
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  const deleteMultiple = () => {
    if (!selectedIds.length) return;
    requestDeletion(selectedIds);
  };

  const createOutfit = () => {
    if (selectedIds.length < 1) return;
    if (board.locked || !editingMode) return;
    const outfit: Outfit = {
      id: crypto.randomUUID(),
      name: `Board ${board.outfits.length + 1}`,
      itemIds: selectedIds,
      budget: null,
      color: boardPalette[board.outfits.length % boardPalette.length],
      presentation: boardTemplates[0].presentation,
      elements: [],
      preserveWhenEmpty: false,
      fitGroupedContents: true,
    };
    const members = board.items.filter(i => selectedIds.includes(i.id));
    const contained = fitGroupMembers(members, outfit);
    const frame = contained && fitContentFrame(contained.map(entry => entry.rect), pageRect(), { top: 145, right: 28, bottom: 36, left: 28 });
    if (!frame || !contained) { announceCanvasAction('Some products extend outside the page. Resize or move them inside the page first.'); return; }
    const positions = new Map(contained.map(entry => [entry.id, {x:entry.rect.x, y:entry.rect.y}]));
    Object.assign(outfit, { customLeft: frame.x, customTop: frame.y, customWidth: frame.width, customHeight: frame.height });
    const selected = new Set(selectedIds);
    setBoard((current) => ({
      ...current,
      items: current.items.map(item => positions.has(item.id) ? { ...item, ...positions.get(item.id) } : item),
      outfits: [
        ...current.outfits.flatMap((candidate) => {
          const itemIds = candidate.itemIds.filter((id) => !selected.has(id));
          return candidate.itemIds.some((id) => selected.has(id)) && itemIds.length === 0 && !candidate.preserveWhenEmpty ? [] : [{ ...candidate, itemIds }];
        }),
        outfit,
      ],
    }));
    setActiveOutfitId(null);
    setItemMenu(null); setBoardMenu(null); setSelectionMenu(null); setItemDetailsOpenId(null);
    setCanvasSelection({ itemIds: [], boardIds: [outfit.id], sectionIds: [] });
  };

  const addTemplate = async (templateId: string) => {
    if (board.locked || !editingMode) return;
    const { instantiateTemplate, starterTemplates } = await import('./templates');
    const template = starterTemplates.find(choice => choice.id === templateId);
    if (!template) return;
    const { width, height } = template.bounds, center = clientToBoard(window.innerWidth / 2, window.innerHeight / 2);
    const occupied = [...boardFrames().map(frame => frame.rect), ...board.items.filter(item => !board.outfits.some(outfit => outfit.itemIds.includes(item.id))).map(itemRect)];
    const space = findBoardSpace({ x: center.x - width / 2, y: center.y - height / 2 }, { width, height }, occupied, pageRect(), MAX_CANVAS_SIZE);
    if (!space) { showCanvasNotice('No room for this template. Make more space and try again.'); return; }
    const made = instantiateTemplate(template, space.pos);
    setBoard(current => ({ ...current, items: [...current.items, ...made.items], outfits: [...current.outfits, ...made.outfits], sections: [...(current.sections ?? []), ...made.sections] }));
    count('template_used', undefined, template.id);
    clearCanvasSelection(); setActiveOutfitId(null); setTemplatePickerOpen(false);
    responsiveAutoFitRef.current = true;
    window.setTimeout(() => overviewCanvas(), 60);
  };
  const createNewBoard = (anchor?: PointerPosition) => {
    if(board.locked || !editingMode) return;
    const template = boardTemplates[0];
    const center = anchor ?? clientToBoard(window.innerWidth / 2, window.innerHeight / 2);
    const size = onPhone() ? { width: 500, height: 620 } : { width: template.width ?? 600, height: template.height ?? 460 };
    const space=findBoardSpace({x:center.x-(anchor?0:size.width/2),y:center.y-(anchor?0:size.height/2)},size,[...boardFrames().map(f=>f.rect),...board.items.filter(i=>!board.outfits.some(o=>o.itemIds.includes(i.id))).map(itemRect)],pageRect(),MAX_CANVAS_SIZE);
    if(!space){showCanvasNotice('No room for a new board. Make more space and try again.');return;}
    const position=space.pos;
    const outfit: Outfit = {
      id: crypto.randomUUID(), name: `Board ${board.outfits.length + 1}`,
      itemIds: [], budget: null, color: boardPalette[board.outfits.length % boardPalette.length],
      customLeft: position.x, customTop: position.y,
      customWidth: size.width, customHeight: size.height,
      presentation: template.presentation,
      elements: [],
      preserveWhenEmpty: true,
    };
    setBoard((current) => ({ ...current, outfits: [...current.outfits, outfit] }));
    count('board_made');
    setActiveOutfitId(null);
    setCanvasSelection({ itemIds: [], boardIds: [outfit.id], sectionIds: [] });
    setBoardSelectionOpen(false);
    setSelectedBoardElement(null);
    setTemplatePickerOpen(false);
    revealBoard(outfit.id);
  };

  const restyleBoard = (outfit: Outfit, templateId: BoardTemplateId) => {
    const template = boardTemplates.find((choice) => choice.id === templateId) ?? boardTemplates[0];
    updateOutfit(outfit.id, { presentation: { ...outfit.presentation, ...template.presentation, layoutPreset: outfit.presentation?.layoutPreset ?? 'freeform' } });
  };

  const moveRoutineStep = (outfit: Outfit, itemId: string, offset: number) => {
    const index = outfit.itemIds.indexOf(itemId);
    const nextIndex = index + offset;
    if (index < 0 || nextIndex < 0 || nextIndex >= outfit.itemIds.length) return;
    const itemIds = [...outfit.itemIds];
    [itemIds[index], itemIds[nextIndex]] = [itemIds[nextIndex], itemIds[index]];
    updateOutfit(outfit.id, { itemIds });
  };

  const relayoutBoard = (outfit: Outfit, layout: LayoutPreset) => {
    if (board.locked || outfit.locked || board.items.some(i => i.locked && outfit.itemIds.includes(i.id))) { announceCanvasAction('Unlock the board and products before re-layout.'); return; }
    if (layout === 'freeform') { updateOutfit(outfit.id, { presentation: { ...outfit.presentation, layoutPreset: layout } }); return; }
    const members = outfit.itemIds.map((id) => board.items.find((item) => item.id === id)).filter((item) => item !== undefined);
    const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
    if (!bounds) return;
    const startX = bounds.left + 34;
    const startY = bounds.top + Math.max(110, (layoutHeights[`header:${outfit.id}`] ?? 70) + 42);
    if (layout === 'masonry' || layout === 'collage') {
      const positions = new Map<string, PointerPosition>();
      const scales = new Map<string, number>();
      if (layout === 'masonry') {
        const columns = [startY, startY, startY];
        members.forEach((item, index) => {
          const column = columns.indexOf(Math.min(...columns));
          const scale = index % 4 === 0 ? 1.08 : index % 3 === 0 ? .9 : 1;
          positions.set(item.id, { x: startX + column * 244, y: columns[column] });
          scales.set(item.id, scale);
          columns[column] += itemHeight({ ...item, scale }, layoutHeights, outfit) + 28;
        });
        updateOutfit(outfit.id, { presentation: { ...outfit.presentation, layoutPreset: layout }, customWidth: Math.max(outfit.customWidth ?? 0, 790), customHeight: Math.max(outfit.customHeight ?? 0, Math.max(...columns) - bounds.top + 40) });
      } else {
        const slots = [
          { x: 35, y: 125, scale: 1.2 }, { x: 360, y: 105, scale: .88 }, { x: 575, y: 210, scale: 1.05 },
          { x: 90, y: 470, scale: .86 }, { x: 330, y: 430, scale: 1.16 }, { x: 635, y: 520, scale: .82 },
        ];
        members.forEach((item, index) => {
          const slot = slots[index % slots.length];
          const page = Math.floor(index / slots.length);
          positions.set(item.id, { x: bounds.left + slot.x, y: bounds.top + slot.y + page * 610 });
          scales.set(item.id, slot.scale);
        });
        updateOutfit(outfit.id, { presentation: { ...outfit.presentation, layoutPreset: layout }, customWidth: Math.max(outfit.customWidth ?? 0, 880), customHeight: Math.max(outfit.customHeight ?? 0, Math.ceil(members.length / slots.length) * 610 + 120) });
      }
      setBoard((current) => ({
        ...current,
        items: current.items.map((item) => positions.has(item.id) ? { ...item, ...positions.get(item.id), scale: scales.get(item.id) } : item),
        outfits: current.outfits.map((candidate) => candidate.id === outfit.id ? { ...candidate, presentation: { ...candidate.presentation, layoutPreset: layout } } : candidate),
      }));
      return;
    }
    const groups = new Map<string, Item[]>();
    members.forEach((item) => {
      const category = productCategory(item.title);
      groups.set(category, [...(groups.get(category) ?? []), item]);
    });
    const ordered = layout === 'category-rows' || layout === 'capsule' ? [...groups.values()].flat() : members;
    const positions = new Map<string, PointerPosition>();
    let row = 0;
    let column = 0;
    let previousCategory = '';
    ordered.forEach((item, index) => {
      const category = productCategory(item.title);
      if ((layout === 'category-rows' || layout === 'capsule') && previousCategory && category !== previousCategory) { row += 1; column = 0; }
      if (column >= (layout === 'editorial' ? 2 : 3)) { row += 1; column = 0; }
      const gapX = layout === 'editorial' || layout === 'capsule' ? 282 : 244;
      const gapY = layout === 'editorial' ? 405 : 375;
      const offsetX = layout === 'editorial' && index % 2 ? 28 : 0;
      positions.set(item.id, { x: startX + column * gapX + offsetX, y: startY + row * gapY });
      column += 1;
      previousCategory = category;
    });
    setBoard((current) => ({
      ...current,
      items: current.items.map((item) => positions.has(item.id) ? { ...item, ...positions.get(item.id) } : item),
      outfits: current.outfits.map((candidate) => candidate.id === outfit.id ? {
        ...candidate,
        presentation: { ...candidate.presentation, layoutPreset: layout },
        customWidth: Math.max(candidate.customWidth ?? 0, Math.min(3, ordered.length) * 244 + 68),
        customHeight: Math.max(candidate.customHeight ?? 0, (row + 1) * 375 + 145),
      } : candidate),
    }));
  };

  const createBoardFromSelection = () => {
    createOutfit();
    setSelectionMenu(null);
  };

  const scaleBoardContents = (outfit:Outfit,factor:number) => {
    if(!editingMode||board.locked||outfit.locked){announceCanvasAction('Unlock the board before scaling its contents.');return;}
    const bounds=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!bounds||!Number.isFinite(factor)||factor<=0)return;
    const members=board.items.filter(i=>outfit.itemIds.includes(i.id));
    if(members.some(i=>i.locked)||outfit.elements?.some(e=>e.locked)){announceCanvasAction('Unlock all products and decorations in this board before scaling.');return;}
    const frame={x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
    const nextItems=members.map(i=>({...i,x:frame.x+(i.x-frame.x)*factor,y:frame.y+(i.y-frame.y)*factor,scale:itemScale(i)*factor,autoPlaced:false}));
    const nextElements=(outfit.elements??[]).map(e=>({...e,x:e.x*factor,y:e.y*factor,width:e.width*factor,height:e.height*factor,textScale:(e.textScale??1)*factor}));
    const allowed=nextItems.every((i,index)=>{
      const previous=members[index], r=itemRect(previous);
      const meta=Math.max(0,r.height-itemArtworkHeight(previous,outfit)*itemScale(previous));
      return i.scale>=.1&&i.scale<=8&&contains(frame,{x:i.x,y:i.y,width:r.width*factor,height:itemArtworkHeight(previous,outfit)*i.scale+meta});
    })&&nextElements.every(e=>contains({x:0,y:0,width:frame.width,height:frame.height},rotatedBounds(e,e.rotation??0))&&e.width>=20&&e.height>=16);
    if(!allowed){announceCanvasAction('Contents would exceed the board or minimum size. Resize the board first.');return;}
    const changed=new Map(nextItems.map(i=>[i.id,i]));
    setBoard(current=>({...current,items:current.items.map(i=>changed.get(i.id)??i),outfits:current.outfits.map(o=>o.id===outfit.id?{...o,customLeft:frame.x,customTop:frame.y,customWidth:frame.width,customHeight:frame.height,elements:nextElements}:o)}));
    announceCanvasAction(factor<1?'Board contents scaled down.':'Board contents scaled up.');
  };
  const updateOutfit = (id: string, change: Partial<Outfit>) => {
    setBoard((current) => ({
      ...current,
      outfits: current.outfits.map((outfit) => (outfit.id === id ? { ...outfit, ...change } : outfit)),
    }));
  };

  const updateBoardStyleOverride = <K extends keyof BoardStyleOverrides>(outfit: Outfit, key: K, value: BoardStyleOverrides[K] | undefined) => {
    const styleOverrides = { ...(outfit.styleOverrides ?? {}), [key]: value };
    if (value === undefined) delete styleOverrides[key];
    updateOutfit(outfit.id, { styleOverrides: Object.keys(styleOverrides).length ? styleOverrides : undefined });
  };

  const openBudgetEditor = (outfit: Outfit) => {
    if(board.locked||outfit.locked){announceCanvasAction('Unlock the board before editing its budget.');return;}
    setItemMenu(null); setSelectionMenu(null); setQuickAdd(null);
    setBudgetDraft(outfit.budget === null ? '' : String(outfit.budget));
    setBudgetCurrencyDraft(outfit.budgetCurrency || userSettings.preferredCurrency);
    setBudgetError('');
    setBudgetEditorId(outfit.id);
    setBoardMenu(null);
  };

  const closeSizingEditor = () => {
    setIsSizingOpen(false);
    setIsSettingsOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => appShellRef.current?.querySelector<HTMLButtonElement>('.sizing-settings-button')?.focus({ preventScroll: true })));
  };

  const closeShareToast = () => {
    setLastShareLink('');
    const target = lastOutsideSurfaceFocusRef.current;
    const fallback = appShellRef.current?.querySelector<HTMLButtonElement>('.settings-icon-button');
    requestAnimationFrame(() => {
      const returnTarget = target?.isConnected ? target : fallback;
      returnTarget?.focus({ preventScroll: true });
    });
  };

  const openProductPriceEditor = (itemId: string) => {
    if(board.locked||board.items.some(i=>i.id===itemId&&i.locked)||board.outfits.some(o=>o.locked&&o.itemIds.includes(itemId))){announceCanvasAction('Unlock the product and its board before editing.');return;}
    setItemMenu(null); setBoardMenu(null); setSelectionMenu(null); setQuickAdd(null); setTextMenu(null);
    setSelectedIds([itemId]); setActiveOutfitId(null); setSelectedBoardElement(null); setBoardElementInspectorOpen(false);
    setInspectorTab('details'); setItemDetailsOpenId(itemId);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const input = appShellRef.current?.querySelector<HTMLInputElement>('.selected-product-inspector input[placeholder="Enter product price"]');
      input?.focus({ preventScroll: true }); input?.scrollIntoView({ block: 'nearest' });
    }));
  };

  const closeInspectorSurface = () => {
    setItemDetailsOpenId(null);
    setActiveOutfitId(null);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
    const target = lastOutsideSurfaceFocusRef.current;
    requestAnimationFrame(() => {
      if (target?.isConnected) { target.focus({ preventScroll: true }); return; }
      const selectedObject = appShellRef.current?.querySelector<HTMLElement>('.sticker.is-selected:not(.template-placeholder), .outfit-label[aria-pressed="true"], .canvas-section.is-active');
      selectedObject?.focus({ preventScroll: true });
    });
  };

  const updateSizePreference = (category: keyof SizePreferences, system: SizeSystem, value: string) => {
    setUserSettings((settings) => {
      const sizePreferences = { ...settings.sizePreferences };
      if (value) sizePreferences[category] = { system, value };
      else delete sizePreferences[category];
      return { ...settings, sizePreferences };
    });
    setBoard((current) => ({
      ...current,
      items: current.items.map((item) => isSizedProduct(item) ? { ...item, availability: '', availabilityVerified: false } : item),
    }));
  };

  const sizingPreferenceRow = (category: keyof SizePreferences, label: string, kind: 'clothing' | 'bottoms' | 'shoes', general = false) => {
    const preference = userSettings.sizePreferences[category];
    const inherited = userSettings.sizePreferences.generalClothing;
    const system = preference?.system ?? inherited?.system ?? 'US/CA';
    const numericSizes = kind === 'shoes' ? regionalShoeSizes[system] : regionalClothingSizes[system];
    const waistSizes = kind === 'bottoms' && system === 'US/CA' ? Array.from({ length: 18 }, (_, index) => String(index + 23)) : [];
    return <fieldset className="size-preference-row" key={category}>
      <legend>{label}</legend>
      <label>System<select value={system} onChange={(event) => updateSizePreference(category, event.target.value === 'UK' ? 'UK' : event.target.value === 'EU' ? 'EU' : event.target.value === 'AU' ? 'AU' : 'US/CA', preference?.value ?? '')}>{sizeSystems.map((value) => <option key={value} value={value}>{value === 'US/CA' ? 'United States / Canada' : value}</option>)}</select></label>
      <label>Size<select value={preference?.value ?? ''} onChange={(event) => updateSizePreference(category, system, event.target.value)}>
        <option value="">{general ? 'Not set' : 'Use general clothing size'}</option>
        {kind !== 'shoes' && <optgroup label="Letter sizes">{alphaSizes.map((size) => <option key={size} value={size}>{size}</option>)}</optgroup>}
        <optgroup label={`${system} ${kind === 'shoes' ? 'shoe' : 'numeric'} sizes`}>{numericSizes.map((size) => <option key={`numeric-${size}`} value={size}>{size}</option>)}</optgroup>
        {waistSizes.length > 0 && <optgroup label="Waist sizes (inches)">{waistSizes.map((size) => <option key={`waist-${size}`} value={`${size}W`}>{size}W</option>)}</optgroup>}
      </select></label>
    </fieldset>;
  };

  const updateBoardElement = (outfitId: string, elementId: string, change: Partial<BoardElement>, restore = false) => {
    const outfitNow=board.outfits.find(o=>o.id===outfitId), elementNow=outfitNow?.elements?.find(e=>e.id===elementId);
    if(!outfitNow||!elementNow||!editingMode||board.locked||outfitNow.locked)return;
    let requiredBoardHeight:number|undefined;
    const geometryKeys=['x','y','width','height','rotation','textScale','content','textSize','textPreset','fontFamily','fontSize','fontWeight','fontStyle','letterSpacing','lineHeight'];
    // A text edit may resize its frame. Explicitly unlock before any reflow or geometry edit.
    if(elementNow.locked && geometryKeys.some(k=>k in change) && !restore){announceCanvasAction('Unlock this element to edit its text or size.');return;}
    if(!restore && !outfitNow.presentation?.layeredTemplate && !outfitNow.presentation?.visualTemplate){
      const b=getOutfitBounds(outfitNow,board.items,layoutHeights);
      if(b){
        const bounds={x:0,y:0,width:b.width,height:b.height};
        const next={...elementNow,...change};
        const affectsText=next.type==='text' && geometryKeys.some(k=>k in change && !['x','y','rotation','textScale'].includes(k));
        if(affectsText && !(change.width!==undefined||change.height!==undefined) && !outfitNow.clipContents){
          next.width=Math.min(Math.max(44,next.width),Math.max(44,b.width-next.x));
          // Measure the real CSS wrapping in logical world units, not zoomed screen pixels.
          const probe=document.createElement('div');
          probe.className=`board-element board-element-text text-preset-${next.textPreset??'clean'} text-size-${next.textSize??'medium'} ${next.textFrame?`text-frame-${next.textFrame}`:''}`;
          Object.assign(probe.style,{left:'0',top:'0',width:`${next.width}px`,height:'auto',visibility:'hidden',pointerEvents:'none',transform:'none',fontFamily:next.fontFamily??'',fontSize:next.fontSize?`${next.fontSize}px`:'',lineHeight:next.lineHeight?String(next.lineHeight):''});
          const span=document.createElement('span');span.textContent=next.content??'';span.style.maxHeight='none';span.style.overflow='visible';span.style.whiteSpace='pre-wrap';probe.style.setProperty('--ordinary-text-scale',String(next.textScale??1));probe.append(span);
          (worldRef.current??document.body).append(probe);
          const needed=Math.max(34,Math.ceil(Math.max(probe.offsetHeight,span.scrollHeight))+2);
          probe.remove();
          next.height=Math.max(needed,next.height);
          // Enlarged text makes its board taller. If the canvas has no room left for that, reject the edit visibly.
          const most=wholeCanvasRect();if(b.top+next.y+next.height>most.y+most.height){announceCanvasAction('There is no room for more text here.');return;}
          change={...change,width:next.width,height:next.height};
          if(next.y+next.height>b.height){
            const h=next.y+next.height;
            requiredBoardHeight=h;
            bounds.height=h;
          }
        }
        if(geometryKeys.some(k=>['x','y','width','height'].includes(k)&&k in change)){
          const maxW=Math.max(elementNow.width,bounds.width),maxH=Math.max(elementNow.height,bounds.height);
          const width=Math.max(1,Math.min(maxW,change.width??elementNow.width)),height=Math.max(1,Math.min(maxH,change.height??elementNow.height));
          const pos=clampPosition({x:change.x??elementNow.x,y:change.y??elementNow.y},{width,height},bounds);
          change={...change,...pos,width,height};
        }
      }
    }
    setBoard((current) => ({
      ...current,
      outfits: current.outfits.map((outfit) => outfit.id === outfitId
        ? { ...outfit, ...(requiredBoardHeight!==undefined?{customHeight:requiredBoardHeight}:{}), elements: (outfit.elements ?? []).map((element) => element.id === elementId ? { ...element, ...change } : element) }
        : outfit),
    }));
  };

  const editTemplateText = (outfit: Outfit, element: BoardElement, target: HTMLElement) => {
    if (element.type !== 'text' || !(outfit.presentation?.layeredTemplate || outfit.presentation?.visualTemplate)) {
      setActiveOutfitId(outfit.id); setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id }); setInspectorTab('details'); setBoardElementInspectorOpen(true); return;
    }
    inlineTextOriginal.current = structuredClone(element);
    const rect = target.getBoundingClientRect();
    setInlineTextEdit({ outfitId: outfit.id, elementId: element.id, x: rect.left, y: rect.top >= 126 ? rect.top - 62 : rect.bottom + 22 });
    setActiveOutfitId(outfit.id); setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id }); setSelectedIds([]); setBoardElementInspectorOpen(false);
  };
  const changeInlineText = (change: Partial<BoardElement>) => {
    if (!inlineTextEdit) return;
    const outfit = board.outfits.find((entry) => entry.id === inlineTextEdit.outfitId);
    const element = outfit?.elements?.find((entry) => entry.id === inlineTextEdit.elementId);
    if (!outfit || !element) return;
    const next = { ...element, ...change };
    if (next.textFrame) {
      const canvas = document.createElement('canvas'); const context = canvas.getContext('2d');
      if (context) {
        const size = next.fontSize ?? 21;
        context.font = `${next.fontStyle ?? 'normal'} ${next.fontWeight ?? 400} ${size}px ${next.fontFamily ?? 'Arial'}`;
        const measure = (value: string) => context.measureText(value).width + Math.max(0, value.length - 1) * (next.letterSpacing ?? 0);
        const geometry = fitFramedText(next.content ?? '', measure, size, next.textScale ?? 1, outfit.customWidth ?? 735, next.textFrame, next.lineHeight ?? 1.1);
        next.x = Math.max(24, Math.min((outfit.customWidth ?? 735) - geometry.width - 24, element.x + element.width / 2 - geometry.width / 2));
        next.y = Math.max(24, element.y + element.height / 2 - geometry.height / 2); next.width = geometry.width; next.height = geometry.height;
      }
    }
    updateBoardElement(outfit.id, element.id, next);
  };
  useEffect(() => {
    if (!textMenu) return;
    const dismiss = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest('.text-context-menu')) setTextMenu(null); };
    document.addEventListener('pointerdown', dismiss); return () => document.removeEventListener('pointerdown', dismiss);
  }, [textMenu]);
  const finishInlineText = (cancel = false) => {
    if (cancel && inlineTextEdit && inlineTextOriginal.current) updateBoardElement(inlineTextEdit.outfitId, inlineTextEdit.elementId, inlineTextOriginal.current,true);
    inlineTextOriginal.current = null; setInlineTextEdit(null);
  };
  useEffect(() => {
    if (!inlineTextEdit) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest('.inline-text-tools, .inline-template-editor')) finishInlineText(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [inlineTextEdit]);

  const addTextElement = (outfit: Outfit) => {
    if(!editingMode||board.locked||outfit.locked)return;
    const element: BoardElement = {
      id: crypto.randomUUID(), type: 'text', content: 'Add a short note', x: 42, y: 120,
      width: 240, height: 58, color: '#443b34', textPreset: 'clean', textSize: 'medium', textAlign: 'left',
      zIndex: Math.max(0, ...(outfit.elements ?? []).map((entry) => entry.zIndex ?? 0)) + 1,
    };
    const b=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!b||element.width>b.width||element.height>b.height){announceCanvasAction('Expand the board first.');return;}
    Object.assign(element,clampPosition(element,element,{x:0,y:0,width:b.width,height:b.height}));
    updateOutfit(outfit.id, { elements: [...(outfit.elements ?? []), element] });
    setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id });
  };

  const addDecorativeImage = (outfit: Outfit, imageUrl: string) => {
    if(!editingMode||board.locked||outfit.locked)return;
    const element: BoardElement = {
      id: crypto.randomUUID(), type: 'image', imageUrl, x: 48, y: 130, width: 230, height: 210,
      zIndex: Math.max(0, ...(outfit.elements ?? []).map((entry) => entry.zIndex ?? 0)) + 1,
    };
    const b=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!b||element.width>b.width||element.height>b.height){announceCanvasAction('Expand the board first.');return;}
    Object.assign(element,clampPosition(element,element,{x:0,y:0,width:b.width,height:b.height}));
    updateOutfit(outfit.id, { elements: [...(outfit.elements ?? []), element] });
    setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id });
  };

  const duplicateBoardElement = (outfit: Outfit, element: BoardElement) => {
    if(!editingMode||board.locked||outfit.locked)return;
    const b=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!b)return;
    const position=clampPosition({x:element.x+24,y:element.y+24},element,{x:0,y:0,width:b.width,height:b.height});
    const duplicate = { ...element, ...position, id: crypto.randomUUID(), locked:false, zIndex: Math.max(0, ...(outfit.elements ?? []).map((entry) => entry.zIndex ?? 0)) + 1 };
    updateOutfit(outfit.id, { elements: [...(outfit.elements ?? []), duplicate] });
    setSelectedBoardElement({ outfitId: outfit.id, elementId: duplicate.id });
  };

  const removeBoardElement = (outfitId: string, elementId: string) => {
    const outfit = board.outfits.find((entry) => entry.id === outfitId);
    if (outfit && editingMode) setBoard(current=>({...current,outfits:current.outfits.map(o=>o.id===outfitId?{...o,elements:(o.elements??[]).filter(e=>e.id!==elementId)}:o)}));
    setSelectedBoardElement(null);
  };

  const clearCanvasSelection = () => {
    setCanvasSelection(emptyCanvasSelection());
    setBoardSelectionOpen(false);
    setActiveOutfitId(null);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
    setItemDetailsOpenId(null);
    setAlternativeItemId(null);
    setRenamingSectionId(null);
    setSectionStyleOpenId(null);
    setSectionMobileEditorId(null);
    setRenamingOutfitId(null);
    setBudgetEditorId(null);
    setItemMenu(null);
    announceCanvasAction('Selection cleared.');
    setBoardMenu(null);
    setSelectionMenu(null);
    setQuickAdd(null);

  };

  const beginGesture = (event: React.PointerEvent, kind: CanvasGestureKind): boolean => {
    if (canvasGestureRef.current) return false;
    canvasGestureRef.current = startCanvasGesture(kind, event.pointerId, event.pointerType, event.clientX, event.clientY);
    return true;
  };

  const advanceGesture = (event: React.PointerEvent, kind: CanvasGestureKind): boolean => {
    const gesture = canvasGestureRef.current;
    if (!gestureMatches(gesture, kind, event.pointerId)) return false;
    const next = advanceCanvasGesture(gesture, event.pointerId, event.clientX, event.clientY);
    canvasGestureRef.current = next;
    return next.dragging;
  };

  const finishGesture = (event: React.PointerEvent, kind: CanvasGestureKind): CanvasGesture | null => {
    const gesture = canvasGestureRef.current;
    if (!gestureMatches(gesture, kind, event.pointerId)) return null;
    canvasGestureRef.current = clearCanvasGesture(gesture, kind, event.pointerId);
    return gesture;
  };

  const openPasteAt = (x: number, y: number) => {
    if (!editingMode) return;
    selectionRef.current = null;
    canvasGestureRef.current = null;
    panRef.current = null;
    setSelectionBox(null);
    setItemDetailsOpenId(null);
    setActiveOutfitId(null);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
    setItemMenu(null);
    setBoardMenu(null);
    setSelectionMenu(null);
    setQuickAddUrl('');
    setQuickAddError('');
    const boardId = boardAtPoint(boardFrames(),clientToBoard(x,y))?.id;
    const zoom = viewportRef.current.zoom;
    const scale = Math.max(.1, Math.min(1, (boardRef.current?.clientWidth ?? 350) * .72 / (cardWidth * zoom)));
    setQuickAdd({ x, y, position: clientToBoard(x, y), boardId: boardId ?? '', scale });
  };

  const showItemMenu = (sticker: HTMLElement, x: number, y: number) => {
    const id = sticker.dataset.itemId;
    if (!id) return;
    const rect = sticker.getBoundingClientRect();
    const visual = window.visualViewport;
    const viewLeft = visual?.offsetLeft ?? 0;
    const viewTop = visual?.offsetTop ?? 0;
    const viewRight = viewLeft + (visual?.width ?? window.innerWidth);
    const viewBottom = viewTop + (visual?.height ?? window.innerHeight);
    const menuWidth = Math.min(220, viewRight - viewLeft - 24);
    const menuHeight = Math.min(320, viewBottom - viewTop - 24);
    const roomRight = viewRight - rect.right - 8;
    const menuX = Math.max(viewLeft+12,Math.min(x,viewRight-menuWidth-12));
    const menuY = Math.max(viewTop + 12, Math.min(y, viewBottom - menuHeight - 12));
    setItemDetailsOpenId(null);
    setActiveOutfitId(null);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
    setQuickAdd(null);
    if (selectedIds.includes(id) && selectedIds.length > 1) { setSelectionMenu({ x, y }); setItemMenu(null); return; }
    setSelectedIds([id]);
    setSelectionMenu(null);
    setItemMenu({ id, x: menuX, y: menuY });
  };

  const pasteQuickAddClipboard = async () => {
    const field = document.querySelector<HTMLInputElement>('.quick-add input');
    setQuickAddError('');
    try {
      const text = await navigator.clipboard.readText();
      const value = text.trim().replace(/\s+/g,' ');
      // On a phone one press is enough: a copied link goes straight on.
      if (value) { setQuickAddError(''); setQuickAddUrl(value); if (touchScreen) addQuickLinks(value); }
      else {
        field?.focus({ preventScroll: true });
        setProcessingLabel('Copy a product link first, then paste it here.');
      }
    } catch {
      field?.focus({ preventScroll: true });
      setProcessingLabel('Tap the link field, then touch and hold it and choose Paste.');
    }
    window.setTimeout(() => setProcessingLabel(null), 3000);
  };

  // One finger moves the canvas, wherever it lands. Only something already picked moves with the finger.
  const fingerPans = (event: React.PointerEvent, picked: boolean) => event.pointerType === 'touch' && (multiSelectMode || !picked);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const isSecondTap = (x: number, y: number) => {
    const now = Date.now(), last = lastTapRef.current, twice = Boolean(last && now - last.at < 380 && Math.hypot(x - last.x, y - last.y) < 32);
    lastTapRef.current = twice ? null : { at: now, x, y };
    return twice;
  };
  const byFingerRef = useRef(false), tapHintsRef = useRef(0);
  const clearLongPress = () => {
    const pending = longPressRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pending.target.classList.remove('long-press-pending');
    longPressRef.current = null;
  };

  const handleCanvasPointerDownCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    byFingerRef.current=event.pointerType==='touch';
    if(!touchPointersRef.current.size){suppressGestureClickUntilRef.current=0;longPressTriggeredRef.current=false;}
    if (event.pointerType !== 'touch' || event.button !== 0) {setContextInput('pointer');return;}
    setContextInput('touch');
    const target = event.target instanceof HTMLElement ? event.target : null;
    const productTarget = target?.closest<HTMLElement>('.sticker');
    const productLongPress = editingMode && !navigationMode && Boolean(productTarget && !target?.closest('button, a, input, textarea, select, [contenteditable]'));
    const touchSurface = target && !target.closest('button, a, input, textarea, select, summary, [contenteditable="true"], .item-menu, .board-menu, .selection-menu, .quick-add, .zoom-controls, .topbar, .inspector');
    if (productLongPress || (editingMode && !multiSelectMode && !navigationMode && (touchSurface || target?.closest(".outfit-label")))) {
      clearLongPress();
      longPressTriggeredRef.current = false;
      const outfitTarget = target?.closest<HTMLElement>('.outfit-frame') ?? null;
      const elementTarget=target?.closest<HTMLElement>('.board-element')??null;
      const sectionTarget=target?.closest<HTMLElement>('.canvas-section')??null;
      const pendingTarget = productTarget ?? elementTarget ?? outfitTarget ?? sectionTarget ?? event.currentTarget;
      pendingTarget.classList.add('long-press-pending');
      const timer = window.setTimeout(() => {
        pendingTarget.classList.remove('long-press-pending');
        longPressRef.current = null;
        longPressTriggeredRef.current = true;
        setContextInput('touch');
        // Cancel an unstarted drag so releasing a long press cannot alter geometry.
        dragRef.current=null; outfitDragRef.current=null; boardElementDragRef.current=null;
        sectionDragRef.current=null; canvasGestureRef.current=null; selectionRef.current=null;
        panRef.current=null; setSelectionBox(null); setIsPanning(false);
        try {navigator.vibrate?.(8);} catch { /* iOS does not expose vibration. */ }
        if (productTarget) {
          showItemMenu(productTarget, event.clientX, event.clientY);
        } else if (!elementTarget && outfitTarget && !target?.closest('.outfit-header')) {
          // An empty spot on a board: add to that board. Its name still opens the board's own menu.
          openPasteAt(event.clientX, event.clientY);
        } else if (elementTarget || outfitTarget || sectionTarget) {
          pendingTarget.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY,
          }));
        } else openPasteAt(event.clientX, event.clientY);
      }, 465);
      longPressRef.current = { timer, target: pendingTarget, start: { x: event.clientX, y: event.clientY }, pointerId: event.pointerId };
    }

    // A board's name is a button, but a finger that lands on it can still be half of a pinch.
    if (target?.closest('button:not(.outfit-label), a, input, textarea, select, summary, [contenteditable="true"], .item-menu, .board-menu, .selection-menu, .quick-add, .zoom-controls')) return;
    touchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchPointersRef.current.size < 2) return;
    const objectGestureStarted = Boolean(dragRef.current || resizeRef.current || outfitDragRef.current
      || outfitResizeRef.current || sectionDragRef.current || sectionResizeRef.current
      || boardElementDragRef.current || boardElementResizeRef.current);
    // A second contact always becomes a camera gesture. Geometry previews that
    // have not been committed are discarded instead of moving a product.
    if(outfitResizeRef.current)restoreBoardResizePreview(outfitResizeRef.current);
    if(dragRef.current)clearDragPreview();
    flushPanFrame();
    if (objectGestureStarted) { dragRef.current = null; resizeRef.current = null; outfitDragRef.current = null; outfitResizeRef.current = null; sectionDragRef.current = null; sectionResizeRef.current = null; boardElementDragRef.current = null; boardElementResizeRef.current = null; }
    const pointers = [...touchPointersRef.current.entries()].slice(0, 2);
    if (pointers.length < 2) return;
    const geometry = pinchGeometry(pointers[0][1], pointers[1][1]);
    const viewportRect = event.currentTarget.getBoundingClientRect();
    geometry.midpoint.x -= viewportRect.left; geometry.midpoint.y -= viewportRect.top;
    if (!geometry.distance) return;
    clearLongPress();
    selectionRef.current = null;
    panRef.current = null;
    canvasGestureRef.current = null;
    setSelectionBox(null);
    setIsPanning(true);
    pinchGestureRef.current = {
      pointerIds: [pointers[0][0], pointers[1][0]],
      viewport: viewportRef.current,
      midpoint: geometry.midpoint,
      distance: geometry.distance,
    };
    suppressGestureClickUntilRef.current=performance.now()+350;
    productTapRef.current=null;
    for(const [pointerId] of pointers)try { event.currentTarget.setPointerCapture(pointerId); } catch { /* Pointer may already be inactive. */ }
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCanvasPointerMoveCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' && longPressRef.current?.pointerId === event.pointerId) {
      const { start } = longPressRef.current;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CANVAS_TOUCH_DRAG_THRESHOLD) clearLongPress();
    }
    if (!pinchGestureRef.current || !pinchGestureRef.current.pointerIds.includes(event.pointerId)) return;
    touchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchGestureRef.current;
    const first = touchPointersRef.current.get(pinch.pointerIds[0]);
    const second = touchPointersRef.current.get(pinch.pointerIds[1]);
    if (!first || !second) return;
    const geometry = pinchGeometry(first, second);
    const viewportRect = event.currentTarget.getBoundingClientRect();
    geometry.midpoint.x -= viewportRect.left; geometry.midpoint.y -= viewportRect.top;
    pendingPinchViewportRef.current = pinchViewport(pinch.viewport, pinch.midpoint, geometry.midpoint, pinch.distance, Math.max(geometry.distance, pinch.distance * leastZoom() / pinch.viewport.zoom));
    zoomAnchorRef.current = geometry.midpoint;
    if (pinchFrameRef.current === null) pinchFrameRef.current = window.requestAnimationFrame(() => {
      pinchFrameRef.current = null;
      if (pendingPinchViewportRef.current) writeWorldViewport(pendingPinchViewportRef.current);
      pendingPinchViewportRef.current = null;
    });
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCanvasPointerUpCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (longPressRef.current?.pointerId === event.pointerId) clearLongPress();
    if (longPressTriggeredRef.current) window.setTimeout(() => { longPressTriggeredRef.current = false; }, 700);
    if (pinchGestureRef.current?.pointerIds.includes(event.pointerId)) {
      event.preventDefault();
      event.stopPropagation();
      flushPinchFrame();
      const pinchedFrom = pinchGestureRef.current.viewport.zoom, anchor = zoomAnchorRef.current;
      zoomAnchorRef.current = null;
      pinchGestureRef.current = null;
      canvasGestureRef.current = null;
      selectionRef.current = null;
      panRef.current = null;
      if (anchor && Math.abs(viewportRef.current.zoom / pinchedFrom - 1) > .02) settleAt(viewportRef.current, anchor);
      else setViewport(viewportRef.current);
      touchPointersRef.current.delete(event.pointerId);
      setSelectionBox(null);
      setIsPanning(false);
      suppressGestureClickUntilRef.current=performance.now()+450;
      // Continue panning with the surviving finger using its current position.
      const remaining=[...touchPointersRef.current.entries()][0];
      if(remaining&&event.type!=='pointercancel'){
        const [id,point]=remaining;panRef.current=point;
        canvasGestureRef.current={...startCanvasGesture('pan',id,'touch',point.x,point.y),dragging:true};
        setIsPanning(true);
      }else touchPointersRef.current.clear();
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }
    touchPointersRef.current.delete(event.pointerId);
  };

  const handleCanvasClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!longPressTriggeredRef.current && performance.now()>=suppressGestureClickUntilRef.current) return;
    longPressTriggeredRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleBoardPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target;
    suppressSectionClickRef.current = false;
    canvasStartTargetRef.current = target;
    if (target instanceof Element) {
      if (!target.closest('.item-menu, .board-menu, .selection-menu, .quick-add, .alternatives-popover')) {
        setItemMenu(null);
        setBoardMenu(null);
        setSelectionMenu(null);
        setQuickAdd(null);
        setAlternativeItemId(null);
      }
    }
    if (![0, 1].includes(event.button) || (target instanceof Element && target.closest('button:not(.outfit-label), a, input, textarea, select, [contenteditable="true"], .zoom-controls, .canvas-add, .inspector, .topbar, .closet-drawer'))) return;
    const finger = event.pointerType === 'touch';
    const sectionSurface = target instanceof Element ? target.closest('.canvas-section') : null;
    const isSectionBackground = sectionSurface === target;
    if (!finger && event.button !== 2 && target instanceof Element && target.closest('.sticker, .outfit-header, .board-element, .canvas-section') && !navigationMode) return;
    if (!finger && sectionSurface && !isSectionBackground && !navigationMode) return;
    if (!sectionSurface && !(event.shiftKey || event.ctrlKey || event.metaKey)) {
      setActiveSectionId(null);
      setRenamingSectionId(null);
      setSectionMobileEditorId(null);
      setSectionStyleOpenId(null);
    }
    // Touch uses the expected spatial-canvas gesture: one finger pans, two fingers zoom.
    // Desktop keeps selection as the default and uses Hand mode or middle-drag to pan.
    const kind: CanvasGestureKind = event.pointerType === 'touch' || event.button === 1 || navigationMode ? 'pan' : 'select';
    if (!beginGesture(event, kind)) return;
    event.currentTarget.focus({preventScroll:true});
    // A finger already belongs to what it landed on, and its tap has to arrive there.
    if (!finger) event.currentTarget.setPointerCapture(event.pointerId);
    const rectangle = event.currentTarget.getBoundingClientRect();
    if (kind === 'select') {
      const start = { x: event.clientX - rectangle.left, y: event.clientY - rectangle.top };
      selectionRef.current = { start, current: start, base: event.shiftKey ? canvasSelection : emptyCanvasSelection(), additive: event.shiftKey, itemsOnly: true };
      return;
    }
    panRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleBoardPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (selectionRef.current) {
      if (!advanceGesture(event, 'select')) return;
      if (canvasStartTargetRef.current instanceof Element && canvasStartTargetRef.current.closest('.canvas-section')) suppressSectionClickRef.current = true;
      const rectangle = event.currentTarget.getBoundingClientRect();
      const next = { ...selectionRef.current, current: { x: event.clientX - rectangle.left, y: event.clientY - rectangle.top } };
      selectionRef.current = next;
      if (selectionFrameRef.current === null) selectionFrameRef.current = window.requestAnimationFrame(() => {
        selectionFrameRef.current = null;
        if (selectionRef.current) setSelectionBox(selectionRef.current);
      });
      return;
    }
    if (!panRef.current) return;
    if (!advanceGesture(event, 'pan')) return;
    if (canvasStartTargetRef.current instanceof Element && canvasStartTargetRef.current.closest('.canvas-section')) suppressSectionClickRef.current = true;
    if (!isPanning) setIsPanning(true);
    const deltaX = event.clientX - panRef.current.x;
    const deltaY = event.clientY - panRef.current.y;
    panRef.current = { x: event.clientX, y: event.clientY };
    pendingPanRef.current.x += deltaX;
    pendingPanRef.current.y += deltaY;
    if (panFrameRef.current === null) panFrameRef.current = window.requestAnimationFrame(() => {
      panFrameRef.current = null;
      const delta = pendingPanRef.current;
      pendingPanRef.current = { x: 0, y: 0 };
      writeWorldViewport({ ...viewportRef.current, x: viewportRef.current.x + delta.x, y: viewportRef.current.y + delta.y }, true);
    });
  };

  const endBoardPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!selectionRef.current) {
      flushPanFrame();
      if (panRef.current) setViewport(viewportRef.current);
    }
    const selection = selectionRef.current;
    const kind = selection ? 'select' : 'pan';
    const gesture = finishGesture(event, kind);
    if (!gesture) return;
    if(gesture.dragging)suppressGestureClickUntilRef.current=performance.now()+250;
    if (gesture.dragging && canvasStartTargetRef.current instanceof Element && canvasStartTargetRef.current.closest('.canvas-section')) suppressSectionClickRef.current = true;
    if (selection && gesture.dragging) {
      const left = Math.min(selection.start.x, selection.current.x);
      const right = Math.max(selection.start.x, selection.current.x);
      const top = Math.min(selection.start.y, selection.current.y);
      const bottom = Math.max(selection.start.y, selection.current.y);
      const worldRect = {
        left: (left - viewport.x) / viewport.zoom,
        top: (top - viewport.y) / viewport.zoom,
        right: (right - viewport.x) / viewport.zoom,
        bottom: (bottom - viewport.y) / viewport.zoom,
      };
      const itemBounds: ItemSelectionBounds[] = board.items.map((item) => {
        const scale = itemScale(item);
        const outfit = board.outfits.find((candidate) => candidate.itemIds.includes(item.id));
        return { id: item.id, left: item.x, top: item.y,
          right: item.x + itemCardWidth(item, outfit) * scale,
          bottom: item.y + itemHeight(item, layoutHeights, outfit), boardId: outfit?.id };
      });
      const boardBounds = board.outfits.flatMap((outfit) => {
        const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
        return bounds ? [{ id: outfit.id, left: bounds.left, top: bounds.top, right: bounds.left + bounds.width,
          bottom: bounds.top + bounds.height, itemIds: outfit.itemIds }] : [];
      });
      const nextSelection = marqueeCanvasSelection(worldRect, itemBounds, selection.itemsOnly ? [] : boardBounds, selection.base, selection.additive);
      setCanvasSelection(selection.itemsOnly ? { itemIds: nextSelection.itemIds, boardIds: [], sectionIds: [] } : normalizeCanvasSelection(nextSelection, boardBounds));
      setSelectionMenu(null);
      setActiveOutfitId(null);
      setBoardSelectionOpen(false);
      setSelectedBoardElement(null);
    } else if (selection && !longPressTriggeredRef.current) {
      clearCanvasSelection();
    } else if (!gesture.dragging && !longPressTriggeredRef.current && !(canvasStartTargetRef.current instanceof Element && canvasStartTargetRef.current.closest('.sticker, .outfit-frame, .board-element, .canvas-section'))) {
      if (!multiSelectMode) clearCanvasSelection();
      if (editingMode && !multiSelectMode && opensOnPrimaryTouch(event.pointerType, event.button) && isSecondTap(event.clientX, event.clientY)) openPasteAt(event.clientX, event.clientY);
    }
    selectionRef.current = null;
    if (selectionFrameRef.current !== null) window.cancelAnimationFrame(selectionFrameRef.current);
    selectionFrameRef.current = null;
    setSelectionBox(null);
    panRef.current = null;
    setIsPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const cancelBoardPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = canvasGestureRef.current;
    if (!gesture || !gestureMatches(gesture, gesture.kind, event.pointerId) || (gesture.kind !== 'select' && gesture.kind !== 'pan')) return;
    canvasGestureRef.current = null;
    selectionRef.current = null;
    if (selectionFrameRef.current !== null) window.cancelAnimationFrame(selectionFrameRef.current);
    selectionFrameRef.current = null;
    flushPanFrame();
    if (panRef.current) setViewport(viewportRef.current);
    panRef.current = null;
    setSelectionBox(null);
    setIsPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleBoardWheel = (event: WheelEvent) => {
    if (event.target instanceof Element && event.target.closest('.format-toolbar, .zoom-controls, .canvas-add, .product-board-reveal .sticker-meta, .alternatives-popover, .quick-add, .item-menu, .board-menu, .selection-menu, input, textarea, select, [contenteditable="true"]')) return;
    if (event.ctrlKey || event.metaKey) {
      // Modifier-wheel zoom is scoped to the canvas; browser zoom remains available
      // from the usual keyboard shortcut and everywhere outside this surface.
      if (event.cancelable) event.preventDefault();
      const bounds = boardRef.current?.getBoundingClientRect();if(!bounds)return;
      const anchor = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      const delta = event.deltaY || event.deltaX;
      const pending = pendingWheelZoomRef.current;
      pendingWheelZoomRef.current = { anchor, factor: (pending?.factor ?? 1) * Math.exp(-delta * 0.002) };
    } else {
      if(event.cancelable)event.preventDefault();
      const delta=canvasWheelPan(event.deltaX,event.deltaY,event.deltaMode,boardRef.current?.clientHeight??window.innerHeight,event.shiftKey);
      wheelPanRef.current.x+=delta.x;wheelPanRef.current.y+=delta.y;
    }
    if (wheelFrameRef.current !== null) return;
    wheelFrameRef.current = window.requestAnimationFrame(() => {
      const delta = wheelPanRef.current;
      wheelPanRef.current = { x: 0, y: 0 };
      wheelFrameRef.current = null;
      const zoom=pendingWheelZoomRef.current;pendingWheelZoomRef.current=null;
      let next={...viewportRef.current,x:viewportRef.current.x+delta.x,y:viewportRef.current.y+delta.y};
      if(zoom){next=zoomViewportAt(next,zoom.anchor,Math.max(leastZoom(),next.zoom*zoom.factor));zoomAnchorRef.current=zoom.anchor;}
      writeWorldViewport(next,!zoom);
      scheduleWheelCommit();
    });
  };

  // React's delegated wheel listeners are passive in Chromium/Safari. Install
  // one scoped non-passive wheel listener so trackpad pinch cannot zoom the page.
  const wheelHandlerRef=useRef(handleBoardWheel);wheelHandlerRef.current=handleBoardWheel;
  useEffect(()=>{const node=boardRef.current;if(!node)return;const handler=(event:WheelEvent)=>wheelHandlerRef.current(event);node.addEventListener('wheel',handler,{passive:false});return()=>node.removeEventListener('wheel',handler);},[]);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setExternalDropTarget(null);
    const position = clientToBoard(event.clientX, event.clientY);
    const targetBoardId = boardAtPoint(boardFrames(),position)?.id;
    const url = event.dataTransfer.getData('text/uri-list').split('\n').find((value) => value.trim() && !value.startsWith('#'))
      || event.dataTransfer.getData('text/plain');
    if (url && !isDirectImageUrl(url)) addLink(url, position, targetBoardId??"");
  };

  const openQuickAdd = (event: React.MouseEvent<HTMLElement>) => {
    if (!editingMode) return;
    const target = event.target;
    // Once the quick-add input is open, preserve the browser's native context
    // menu so right-click Paste works inside the field.
    if (target instanceof Element && (target.closest('input, textarea, select, [contenteditable], a, .inspector, .quick-add, .item-menu, .board-menu, .selection-menu, .zoom-controls, .topbar') || (target.closest('button') && !target.closest('.outfit-label')))) return;
    if (target instanceof Element && target.closest('.board-element')) return;
    event.preventDefault();
    // The synthetic context event generated by a touch hold retains sheet presentation.
    if(!longPressTriggeredRef.current){const native=event.nativeEvent as PointerEvent;setContextInput(native.pointerType==='touch'?'touch':'pointer');}
    const sticker = target instanceof HTMLElement ? target.closest<HTMLElement>('.sticker') : null;
    if (sticker?.dataset.itemId) {
      showItemMenu(sticker, event.clientX, event.clientY);
      return;
    }
    const outfitFrame = target instanceof Element ? target.closest<HTMLElement>('.outfit-frame') : null;
    if (outfitFrame?.dataset.outfitId) {
      setItemDetailsOpenId(null); setActiveOutfitId(null); setSelectedBoardElement(null); setBoardElementInspectorOpen(false);
      if(!validSelectedBoardIds.includes(outfitFrame.dataset.outfitId)) selectBoard(outfitFrame.dataset.outfitId);
      setBoardMenu({ id: outfitFrame.dataset.outfitId, x: event.clientX, y: event.clientY });
      setItemMenu(null);
      setQuickAdd(null);
      return;
    }
    const section = target instanceof HTMLElement ? target.closest<HTMLElement>('.canvas-section') : null;
    if (section?.dataset.sectionId) {
      setItemMenu(null); setBoardMenu(null); setQuickAdd(null); setSelectionMenu(null);
      selectSection(section.dataset.sectionId);
      return;
    }
    if (target instanceof HTMLElement && target.closest('.zoom-controls, .canvas-add, .inspector, .topbar')) return;
    openPasteAt(event.clientX, event.clientY);
  };

  const toggleProductSelection = (item:Item) => setCanvasSelection((current) => {
      const containingBoards = new Set(board.outfits.filter((outfit) => outfit.itemIds.includes(item.id)).map((outfit) => outfit.id));
      const nextBoards = current.boardIds.filter((id) => !containingBoards.has(id));
      return {
        ...current,
        itemIds: selectionAfterItemTap(current.itemIds, item.id, true),
        boardIds: nextBoards,
        sectionIds: [],
      };
    });

  const startItemDrag = (event: React.PointerEvent<HTMLElement>, item: Item) => {
    if (!editingMode) return;
    // Product pointer-down stops canvas bubbling, so the canvas cannot dismiss
    // an open paste panel for us. Close it here before starting item selection.
    setQuickAdd(null);
    setQuickAddUrl('');
    setQuickAddError('');
    if (!canStartObjectGesture(event.button, navigationMode, event.target instanceof Element && Boolean(event.target.closest('button, a, input, textarea, select, [contenteditable="true"]')))) return;
    if (fingerPans(event, selectedIds.includes(item.id))) { itemMovedRef.current = false; return; }
    event.stopPropagation();
    itemMovedRef.current = false;
    setItemMenu(null);
    setBoardMenu(null);
    setSelectionMenu(null);
    setTextMenu(null);
    setItemDetailsOpenId(null);
    setActiveOutfitId(null);
    setBoardSelectionOpen(false);
    setSelectedBoardElement(null);
    const additive = multiSelectMode || event.metaKey || event.ctrlKey || event.shiftKey;
    if (additive) {
      // Touch selection is committed on tap, not pointerdown, so a hold on
      // an already selected item opens the group menu without deselecting it.
      if (event.pointerType !== 'touch' || !multiSelectMode) toggleProductSelection(item);
      return;
    }
    const parentLocked = board.outfits.some(o => o.locked && o.itemIds.includes(item.id));
    if (!item.locked && !board.locked && !parentLocked && !beginGesture(event, 'item')) return;
    setSelectedIds((current) => current.includes(item.id) ? current : selectionAfterItemTap(current, item.id, false));
    if (item.locked || board.locked || parentLocked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const movingIds = selectedIds.includes(item.id) ? selectedIds : [item.id];
    const members = board.items.filter((candidate) => movingIds.includes(candidate.id) && !candidate.locked && !board.outfits.some(o => o.locked && o.itemIds.includes(candidate.id)))
      .map((candidate) => ({ id: candidate.id, x: candidate.x, y: candidate.y }));
    const sourceOutfit = board.outfits.find((outfit) => outfit.itemIds.includes(item.id));
    const sourceBounds = sourceOutfit ? getOutfitBounds(sourceOutfit, board.items, layoutHeights) ?? undefined : undefined;
    dragRef.current = {
      id: item.id,
      start: { x: event.clientX, y: event.clientY },
      itemX: item.x,
      itemY: item.y,
      sourceOutfitId: sourceOutfit?.id,
      sourceBounds,
      members,
      bounds:union(members.flatMap(m=>{const i=board.items.find(i=>i.id===m.id);return i?[itemRect(i)]:[];})),
      nodes:members.flatMap(m=>{const node=worldRef.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(m.id)}"]`);return node?[node]:[];}),
      frames:boardFrames(),zoom:viewportRef.current.zoom,
    };
  };

  const startOutfitDrag = (event: React.PointerEvent<HTMLElement>, outfit: Outfit) => {
    if (!editingMode) return;
    const target = event.target instanceof Element ? event.target : null;
    const interactive = Boolean(target?.closest('button, a, input, textarea, select, [contenteditable="true"], .board-element'));
    const boardTitle = Boolean(target?.closest('.outfit-label'));
    if (!canStartObjectGesture(event.button, navigationMode, interactive && !boardTitle)) return;
    if (fingerPans(event, validSelectedBoardIds.includes(outfit.id))) { itemMovedRef.current = false; return; }
    event.stopPropagation();
    setCanvasSelection({ itemIds: [], boardIds: [outfit.id], sectionIds: [] });
    setItemMenu(null); setBoardMenu(null); setSelectionMenu(null); setQuickAdd(null); setItemDetailsOpenId(null);
    setActiveOutfitId(null); setSelectedBoardElement(null); setBoardElementInspectorOpen(false);
    if (outfit.locked || board.locked) return;
    const bounds = getOutfitBounds(outfit,board.items,layoutHeights);
    if (!bounds) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    itemMovedRef.current = false;
    if (!beginGesture(event, 'board')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    outfitDragRef.current = {
      id: outfit.id,
      start: { x: event.clientX, y: event.clientY },
      zoom: viewportRef.current.zoom,
      snapshot: boardMoveSnapshot(outfit,{x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height}),
    };
    setActiveOutfitId(null);
    setBoardSelectionOpen(false);
    setRenamingSectionId(null);
    setSectionMobileEditorId(null);
    setSectionStyleOpenId(null);
    setRenamingOutfitId(null);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
  };

  const updateSection = (id: string, change: Partial<CanvasSection>) => setBoard((current) => ({ ...current,
    sections: (current.sections ?? []).map((section) => section.id === id ? { ...section, ...change } : section),
  }));

  const startOutfitRename = (outfit: Outfit) => {
    if (!editingMode || outfit.locked || board.locked) return;
    selectBoard(outfit.id);
    titleEditRef.current={id:outfit.id,original:outfit.name,draft:outfit.name};
    setOutfitNameDraft(outfit.name);
    setRenamingOutfitId(outfit.id);
  };
  const finishOutfitRename = (outfitId: string, commit: boolean, restoreFocus = false) => {
    const edit=titleEditRef.current;
    if (!edit || edit.id!==outfitId) return;
    // Consume the session before state changes: Escape cannot be undone by a later blur.
    titleEditRef.current=null;
    const name=finishTitleEdit(edit,outfitId,commit);
    if (name!==undefined) updateOutfit(outfitId,{name});
    setRenamingOutfitId(null);
    if(restoreFocus) requestAnimationFrame(()=>boardRef.current?.querySelector<HTMLElement>(`[data-outfit-id="${CSS.escape(outfitId)}"] .outfit-label`)?.focus({preventScroll:true}));
  };
  const updateTitleDraft = (value:string) => {
    if(titleEditRef.current) titleEditRef.current.draft=value;
    setOutfitNameDraft(value);
  };
  const activateOutfitTitle = (event: React.MouseEvent<HTMLElement>, outfit: Outfit) => {
    // Board editing is contextual: right click, touch and hold, or the keyboard context-menu key.
    selectBoard(outfit.id, event.metaKey || event.ctrlKey || event.shiftKey);
  };
  const selectSection = (id: string) => {
    if (!editingMode) return;
    setActiveSectionId(id);
    setActiveOutfitId(null);
    setBoardSelectionOpen(false);
    setSelectedBoardElement(null);
    setBoardElementInspectorOpen(false);
    setSectionMobileEditorId(null);
    setSectionStyleOpenId(null);
    setRenamingSectionId(null);
    setRenamingOutfitId(null);
  };
  const toggleSectionSelection = (id: string) => {
    if (canvasSelection.sectionIds.includes(id)) {
      setCanvasSelection((current) => ({ ...current, sectionIds: current.sectionIds.filter((sectionId) => sectionId !== id) }));
      setActiveSectionId(null);
    } else selectSection(id);
  };
  const compactSectionViewport = () => typeof window !== 'undefined'
    && window.matchMedia('(max-width: 40rem), (pointer: coarse)').matches;
  const startSectionRename = (section: CanvasSection) => {
    selectSection(section.id);
    if (compactSectionViewport()) setSectionMobileEditorId(section.id);
    else setRenamingSectionId(section.id);
  };
  const showSectionStyle = (section: CanvasSection) => {
    selectSection(section.id);
    if (compactSectionViewport()) setSectionMobileEditorId(section.id);
    else setSectionStyleOpenId(section.id);
  };
  const activateSectionTitle = (event: React.MouseEvent<HTMLElement>, section: CanvasSection) => {
    if (suppressSectionClickRef.current) { suppressSectionClickRef.current = false; return; }
    const now = Date.now();
    const previous = sectionTapRef.current;
    const doubleActivate = event.detail > 1 || (previous?.id === section.id && now - previous.at < 400);
    sectionTapRef.current = doubleActivate ? null : { id: section.id, at: now };
    const coarseSelect = window.matchMedia('(pointer: coarse)').matches && canvasMode === 'select';
    const intent = canvasActivationIntent(doubleActivate ? 'double-activate' : 'click', activeSectionId === section.id);
    if (intent === 'edit') startSectionRename(section);
    else if (coarseSelect) toggleSectionSelection(section.id);
    else selectSection(section.id);
  };
  const sectionKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, section: CanvasSection) => {
    if (shouldIgnoreCanvasKey(event)) return;
    if (event.key !== 'Escape' && event.target !== event.currentTarget) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const intent = canvasActivationIntent('enter', activeSectionId === section.id);
      if (intent === 'edit') startSectionRename(section);
      else selectSection(section.id);
    } else if (event.key === ' ') {
      event.preventDefault();
      toggleSectionSelection(section.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setRenamingSectionId(null);
      setSectionMobileEditorId(null);
      setSectionStyleOpenId(null);
      setActiveSectionId(null);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && activeSectionId === section.id) {
      event.preventDefault();
      if (!editingMode) return;
      if (!userSettings.skipBoardDeleteConfirmation && !window.confirm(`Delete ${section.title} and its boards and products?`)) return;
      setBoard((current) => removeSection(current, section.id, true));
      setActiveSectionId(null);
      setSectionMobileEditorId(null);
      announceCanvasAction(`${section.title} group deleted.`);
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      if (activeSectionId !== section.id) { focusAdjacentCanvasObject(event.currentTarget, event.key); return; }
      const step = event.shiftKey ? 32 : 16;
      nudgeSection(section.id, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
        event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0);
    }
  };
  const focusAdjacentCanvasObject = (current: HTMLElement, key: string) => {
    const objects = Array.from(boardRef.current?.querySelectorAll<HTMLElement>('[data-canvas-keyboard-object]') ?? []);
    if (objects.length < 2) return;
    const index = objects.indexOf(current);
    if (index < 0) return;
    const delta = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    objects[(index + delta + objects.length) % objects.length]?.focus({ preventScroll: true });
  };
  const handleInspectorTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, tab: 'details' | 'look') => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextTab = event.key === 'Home' ? 'details' : event.key === 'End' ? 'look' : tab === 'details' ? 'look' : 'details';
    setInspectorTab(nextTab);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#inspector-tab-${nextTab}`)?.focus({ preventScroll: true });
  };
  const sectionContentBounds = (current: Board, snapshot: ReturnType<typeof sectionSnapshot>): Rect | null => union([
    ...snapshot.outfits.flatMap(o=>{ const b=getOutfitBounds(o,snapshot.items,layoutHeights); return b?[{x:b.left,y:b.top,width:b.width,height:b.height}]:[]; }),
    ...snapshot.items.map(i=>{ const o=current.outfits.find(o=>o.itemIds.includes(i.id)); return {x:i.x,y:i.y,width:itemCardWidth(i,o)*itemScale(i),height:itemHeight(i,layoutHeights,o)}; }),
  ]);
  const constrainedSectionMove = (current:Board, id:string, dx:number, dy:number, snapshot:ReturnType<typeof sectionSnapshot>) => {
    if (current.locked || snapshot.outfits.some(o=>o.locked)) return current;
    const content=sectionContentBounds(current,snapshot);
    const group=union([snapshot.section,...(content?[content]:[])])!;
    const delta=clampDelta(group,{x:dx,y:dy},pageRect());
    return moveSectionFromSnapshot(current,id,delta.x,delta.y,snapshot);
  };
  const resizeSectionTo = (section:CanvasSection, corner:'nw'|'ne'|'sw'|'se', dx:number,dy:number) => {
    if (board.locked || !editingMode) return;
    const content=sectionContentBounds(board,sectionSnapshot(board,section));
    updateSection(section.id,resizeFrame(section,corner,{x:dx,y:dy},pageRect(),content,240,160));
  };
  const nudgeSection = (id: string, dx: number, dy: number) => setBoard((current) => {
    if (current.locked) return current;
    const section = current.sections?.find((entry) => entry.id === id);
    return section ? constrainedSectionMove(current, id, dx, dy, sectionSnapshot(current, section)) : current;
  });

  const startSectionDrag = (event: React.PointerEvent<HTMLElement>, section: CanvasSection) => {
    if (fingerPans(event, activeSectionId === section.id)) return;
    if (!editingMode || board.locked || sectionSnapshot(board,section).outfits.some(o=>o.locked)) { if(editingMode && !navigationMode) {event.stopPropagation();selectSection(section.id);} return; }
    const interactiveTarget = event.target instanceof Element && Boolean(event.target.closest('button, a, input, textarea, select, summary, [contenteditable="true"]'));
    if (!canStartObjectGesture(event.button, navigationMode, interactiveTarget)) return;
    event.preventDefault(); event.stopPropagation();
    if (!beginGesture(event, 'section')) return;
    sectionGestureMovedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    sectionDragRef.current = { id: section.id, start: { x: event.clientX, y: event.clientY }, snapshot: sectionSnapshot(board, section) };
    const coarseSelect = event.pointerType === 'touch' && canvasMode === 'select';
    if (!coarseSelect) selectSection(section.id);
    if (!coarseSelect) {
      setActiveOutfitId(null);
      setBoardSelectionOpen(false);
    }
  };

  const startSectionResize = (event: React.PointerEvent<HTMLElement>, section: CanvasSection, corner:'nw'|'ne'|'sw'|'se'='se') => {
    if (event.button !== 0 || board.locked || !editingMode) return;
    event.preventDefault(); event.stopPropagation();
    if (!beginGesture(event, 'section-resize')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    sectionResizeRef.current = { id: section.id, start: { x: event.clientX, y: event.clientY }, rect: {x:section.x,y:section.y,width:section.width,height:section.height}, content: sectionContentBounds(board,sectionSnapshot(board,section)), corner };
    setActiveSectionId(section.id);
  };

  const moveSectionPointer = (event: React.PointerEvent<HTMLElement>) => {
    const drag = sectionDragRef.current;
    const resize = sectionResizeRef.current;
    if (drag) {
      if (!advanceGesture(event, 'section')) return;
      sectionGestureMovedRef.current = true;
      const dx = (event.clientX - drag.start.x) / viewport.zoom;
      const dy = (event.clientY - drag.start.y) / viewport.zoom;
      setBoard((current) => constrainedSectionMove(current, drag.id, dx, dy, drag.snapshot));
    } else if (resize) {
      if (!advanceGesture(event, 'section-resize')) return;
      updateSection(resize.id,resizeFrame(resize.rect,resize.corner,{x:(event.clientX-resize.start.x)/viewport.zoom,y:(event.clientY-resize.start.y)/viewport.zoom},pageRect(),resize.content,240,160));
    }
  };

  const endSectionPointer = (event: React.PointerEvent<HTMLElement>, cancel = false) => {
    const drag = sectionDragRef.current;
    const resize = sectionResizeRef.current;
    const gesture = finishGesture(event, drag ? 'section' : 'section-resize');
    if (!gesture) return;
    if (drag && gesture.dragging) suppressSectionClickRef.current = true;
    if (drag && gesture.dragging) selectSection(drag.id);
    if (cancel && gesture.dragging && drag) { setBoard((current) => moveSectionFromSnapshot(current, drag.id, 0, 0, drag.snapshot)); dispatchHistory({type:'call-off',group:historyGroup.current}); }
    if (cancel && gesture.dragging && resize) updateSection(resize.id, resize.rect);
    sectionDragRef.current = null;
    sectionResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const startBoardElementDrag = (event: React.PointerEvent<HTMLElement>, outfit: Outfit, element: BoardElement) => {
    if (!editingMode || navigationMode) return;
    if (fingerPans(event, selectedBoardElement?.elementId === element.id)) return;
    if (board.locked || outfit.locked || element.locked) {
      event.stopPropagation();
      setActiveOutfitId(outfit.id);
      setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id });
      setBoardElementInspectorOpen(false);
      setSelectedIds([]);
      return;
    }
    if (!canStartObjectGesture(event.button, navigationMode, event.target instanceof Element && Boolean(event.target.closest('button, a, input, textarea, select, [contenteditable="true"]')))) return;
    event.preventDefault();
    event.stopPropagation();
    if (!beginGesture(event, 'element')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    boardElementDragRef.current = { outfitId: outfit.id, elementId: element.id, start: { x: event.clientX, y: event.clientY }, x: element.x, y: element.y };
    setActiveOutfitId(outfit.id);
    setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id });
    setBoardElementInspectorOpen(false);
    setSelectedIds([]);
  };

  const startBoardElementResize = (event: React.PointerEvent<HTMLButtonElement>, outfit: Outfit, element: BoardElement, corner:'nw'|'ne'|'sw'|'se'='se') => {
    if (board.locked || outfit.locked || element.locked) return;
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (!beginGesture(event, 'element-resize')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const bounds=getOutfitBounds(outfit,board.items,layoutHeights);
    if(!bounds)return;
    boardElementResizeRef.current = { outfitId: outfit.id, elementId: element.id, start: { x: event.clientX, y: event.clientY }, x:element.x,y:element.y,corner,width: element.width, height: element.height, textScale: element.textScale, proportional: outfit.presentation?.layeredTemplate || element.type==='image',parentHeight:outfit.customHeight,parentWidth:outfit.customWidth,bounds:{x:0,y:0,width:bounds.width,height:bounds.height} };
  };

  const moveBoardElement = (event: React.PointerEvent<HTMLElement>) => {
    const resize = boardElementResizeRef.current;
    if (resize) {
      if (!advanceGesture(event, 'element-resize')) return;
      const dx=(event.clientX-resize.start.x)/viewport.zoom,dy=(event.clientY-resize.start.y)/viewport.zoom;
      const rect={x:resize.x,y:resize.y,width:resize.width,height:resize.height};
      if(resize.proportional){
        const next=resizeUniform(rect,resize.corner,{x:dx,y:dy},resize.textScale??1,resize.bounds,Number.EPSILON,8);
        updateBoardElement(resize.outfitId,resize.elementId,{x:next.x,y:next.y,width:next.width,height:next.height,textScale:next.scale});
      }else{
        const next=resizeFrame(rect,resize.corner,{x:dx,y:dy},resize.bounds,null);
        updateBoardElement(resize.outfitId,resize.elementId,next);
      }
      return;
    }
    const drag = boardElementDragRef.current;
    if (!drag) return;
    if (!advanceGesture(event, 'element')) return;
    updateBoardElement(drag.outfitId, drag.elementId, {
      x: drag.x + (event.clientX - drag.start.x) / viewport.zoom,
      y: drag.y + (event.clientY - drag.start.y) / viewport.zoom,
    });
  };

  const endBoardElementMove = (event: React.PointerEvent<HTMLElement>) => {
    const kind = boardElementDragRef.current ? 'element' : 'element-resize';
    if (!finishGesture(event, kind)) return;
    boardElementDragRef.current = null;
    boardElementResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const cancelBoardElementMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = boardElementDragRef.current;
    const resize = boardElementResizeRef.current;
    const gesture = finishGesture(event, drag ? 'element' : 'element-resize');
    if (!gesture) return;
    if (gesture.dragging && drag) updateBoardElement(drag.outfitId, drag.elementId, { x: drag.x, y: drag.y },true);
    if (gesture.dragging && resize) {
      updateBoardElement(resize.outfitId, resize.elementId, { x:resize.x,y:resize.y,width: resize.width, height: resize.height, textScale: resize.textScale },true);
      updateOutfit(resize.outfitId,{customHeight:resize.parentHeight,customWidth:resize.parentWidth});
    }
    boardElementDragRef.current = null;
    boardElementResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const boardResizeSnapshot=(outfit:Outfit,frame:Rect)=>captureBoardResize(outfit,frame,board.items.filter(item=>outfit.itemIds.includes(item.id)).map(item=>({id:item.id,rect:itemRect(item),scale:itemScale(item),artHeight:itemArtworkHeight(item,outfit)*itemScale(item)})),boardHeaderLayout(outfit,frame,layoutHeights[`header:${outfit.id}`]));
  // Titles wrap to the new width, so read their real height before making room for them.
  const measureBoardHeader=(snapshot:BoardResizeSnapshot,next:ResizeTarget):ResizeTarget=>{
    const heading=snapshot.header?worldRef.current?.querySelector<HTMLElement>(`[data-layout-key="header:${snapshot.id}"]`):null;
    if(!heading)return next;
    const before=heading.style.width;
    heading.style.width=boardHeaderWidth(next.width,Boolean(snapshot.members.length||snapshot.elements.length))+'px';
    const headerHeight=heading.offsetHeight;
    heading.style.width=before;
    return {...next,headerHeight};
  };
  const commitParentResize=(snapshot:BoardResizeSnapshot,next:ResizeTarget)=>{
    if(!editingMode||devViewRef.current==='visitor')return;
    const measured=measureBoardHeader(snapshot,next);
    dispatchHistory({type:'edit',group:historyGroup.current,update:current=>applyBoardResize(current,snapshot,measured),unitsOf:canvasUnits,finish:growToHold});
  };
  const restoreBoardResizePreview=(resize:OutfitResizeState)=>{
    if(boardResizeFrameRef.current!==null)cancelAnimationFrame(boardResizeFrameRef.current);
    boardResizeFrameRef.current=null;
    for(const [node,style] of resize.preview)node.setAttribute('style',style);
    resize.preview.clear();
    resize.frame?.removeAttribute('data-resizing-parent');
  };
  const previewBoardResize=(resize:OutfitResizeState)=>{
    const next=measureBoardHeader(resize.snapshot,resize.next), projected=projectBoardResize(resize.snapshot,next);
    resize.frame?.setAttribute('data-resizing-parent','true');
    const patch=(node:HTMLElement|null|undefined,style:Record<string,string>)=>{if(!node)return;if(!resize.preview.has(node))resize.preview.set(node,node.getAttribute('style')??'');for(const [key,value] of Object.entries(style))node.style.setProperty(key,value);};
    const geometry=(r:Rect)=>({left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'});
    patch(resize.frame,geometry(next));
    if(projected.headerLayout){
      const heading=resize.frame?.querySelector<HTMLElement>('.outfit-header');
      const layout=fitBoardHeader(next,projected.headerLayout);
      patch(heading,{top:layout.top+'px',left:layout.left+'px',right:'auto',width:layout.width+'px','max-width':'none','max-height':'none',overflow:'visible',transform:`scale(${layout.scale})`,'transform-origin':'top left'});
    }
    if(!('edgeOnly' in next && next.edgeOnly)) for(const member of projected.members){const node=resize.cards.get(member.id);patch(node,{...geometry(member.rect),'--layout-item-scale':String(member.scale),'--product-label-unit':productLabelUnit(member.rect.height)+'px','--template-label-width':member.rect.width+'px','--template-label-size':Math.max(1,11*member.scale)+'px'});patch(node?.querySelector<HTMLElement>('.sticker-art'),{height:member.cardSize.imageHeight*member.scale+'px'});patch(node?.querySelector<HTMLElement>('.sticker-content'),{'clip-path':'none',height:'100%',overflow:'hidden'});}
    for(const element of projected.elements){const node=resize.elements.get(element.id);patch(node,{...geometry({x:next.x+element.x,y:next.y+element.y,width:element.width,height:element.height}),'clip-path':'none','font-size':element.fontSize!==undefined?element.fontSize+'px':'','letter-spacing':element.letterSpacing!==undefined?element.letterSpacing+'px':'','--ordinary-text-scale':String(element.textScale??1)});}
  };
  const startOutfitResize = (event: React.PointerEvent<HTMLButtonElement>, outfit: Outfit, bounds: { left: number; top: number; width: number; height: number }, corner: OutfitResizeState['corner'] = 'se') => {
    if (event.button !== 0 || outfit.locked || board.locked) return;
    event.preventDefault();
    event.stopPropagation();
    if (!beginGesture(event, 'board-resize')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const frame={x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
    const snapshot=boardResizeSnapshot(outfit,frame);
    const root=worldRef.current;
    const cards=new Map<string,HTMLElement>();const elements=new Map<string,HTMLElement>();
    root?.querySelectorAll<HTMLElement>('[data-item-id]').forEach(node=>{if(outfit.itemIds.includes(node.dataset.itemId??''))cards.set(node.dataset.itemId!,node);});
    root?.querySelectorAll<HTMLElement>('[data-canvas-keyboard-object]').forEach(node=>{const prefix=`element:${outfit.id}:`;const key=node.dataset.canvasKeyboardObject??'';if(key.startsWith(prefix))elements.set(key.slice(prefix.length),node);});
    outfitResizeRef.current={id:outfit.id,startX:event.clientX,startY:event.clientY,zoom:viewportRef.current.zoom,corner,snapshot,next:frame,preview:new Map(),frame:event.currentTarget.closest<HTMLElement>('.outfit-frame'),cards,elements};
    outfitDragRef.current = null;
    setActiveOutfitId(null);
    setCanvasSelection({itemIds:[],boardIds:[outfit.id],sectionIds:[]});
  };

  const moveOutfit = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = outfitResizeRef.current;
    if (resize) {
      if (!advanceGesture(event, 'board-resize')) return;
      itemMovedRef.current=true;
      resize.next=resizeBoardFrame(resize.snapshot,resize.corner,{x:(event.clientX-resize.startX)/resize.zoom,y:(event.clientY-resize.startY)/resize.zoom},pageRect());
      if(boardResizeFrameRef.current===null)boardResizeFrameRef.current=requestAnimationFrame(()=>{boardResizeFrameRef.current=null;if(outfitResizeRef.current===resize)previewBoardResize(resize);});
      return;
    }
    const drag = outfitDragRef.current;
    if (!drag) return;
    if (!advanceGesture(event, 'board')) return;
    itemMovedRef.current = true;
    commitParentMove(drag.snapshot,{x:(event.clientX-drag.start.x)/drag.zoom,y:(event.clientY-drag.start.y)/drag.zoom});
  };

  const endOutfitDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const kind = outfitDragRef.current ? 'board' : 'board-resize';
    const gesture = finishGesture(event, kind);
    if (!gesture) return;
    const resize=outfitResizeRef.current;
    if(resize){restoreBoardResizePreview(resize);if(gesture.dragging){const next=resizeBoardFrame(resize.snapshot,resize.corner,{x:(event.clientX-resize.startX)/resize.zoom,y:(event.clientY-resize.startY)/resize.zoom},pageRect());commitParentResize(resize.snapshot,next);}}
    if (gesture.dragging && (outfitDragRef.current||outfitResizeRef.current)) {
      setSelectedBoardIds([(outfitDragRef.current??outfitResizeRef.current)!.id]);
      itemMovedRef.current=true;
    }
    outfitDragRef.current = null;
    outfitResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const cancelOutfitDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = outfitDragRef.current;
    const resize = outfitResizeRef.current;
    const gesture = finishGesture(event, drag ? 'board' : 'board-resize');
    if (!gesture) return;
    if (gesture.dragging && drag) { commitParentMove(drag.snapshot,{x:0,y:0}); dispatchHistory({type:'call-off',group:historyGroup.current}); }
    if (resize) restoreBoardResizePreview(resize);
    outfitDragRef.current = null;
    outfitResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const clampGroupDelta = (members: DragState['members'], deltaX: number, deltaY: number) => {
    if (!members.length) return { x: deltaX, y: deltaY };
    const items = members.map((member) => ({ member, item: board.items.find((candidate) => candidate.id === member.id) })).filter((entry): entry is { member: DragState['members'][number]; item: Item } => Boolean(entry.item));
    if (!items.length) return { x: deltaX, y: deltaY };
    const bounds = union(items.map(({member,item}) => ({...itemRect(item),x:member.x,y:member.y})))!;
    return clampDelta(bounds,{x:deltaX,y:deltaY},pageRect());
  };

  const moveItem = (event: React.PointerEvent<HTMLElement>) => {
    const resize = resizeRef.current;
    if (resize) {
      if (!advanceGesture(event, 'item-resize')) return;
      const delta = { x: (event.clientX - resize.startX) / resize.zoom, y: (event.clientY - resize.startY) / resize.zoom };
      const rect = { x: resize.x, y: resize.y, width: resize.width, height: resize.height };
      itemMovedRef.current = true;
      if(isCorner(resize.corner)) {
        const next = resizeUniform(rect, resize.corner, delta, resize.scale, pageRect(),Math.min(resize.scale,resize.scale*24/Math.min(rect.width,rect.height)));
        updateItem(resize.id, { x: next.x, y: next.y, scale: next.scale, cardSize:{width:rect.width/resize.scale,imageHeight:resize.artHeight/resize.scale,height:rect.height/resize.scale} });
      } else updateItem(resize.id,resizeProductEdge(rect,resize.corner,delta,resize.scale,resize.artHeight,pageRect(),24));
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    if (!advanceGesture(event, 'item')) return;
    itemMovedRef.current = true;
    const requested={x:(event.clientX-drag.start.x)/drag.zoom,y:(event.clientY-drag.start.y)/drag.zoom};
    const delta=drag.bounds?clampDelta(drag.bounds,requested,pageRect()):requested;
    drag.pending={...delta,clientX:event.clientX,clientY:event.clientY};
    if(dragPreviewFrameRef.current===null)dragPreviewFrameRef.current=requestAnimationFrame(()=>{
      dragPreviewFrameRef.current=null;const p=drag.pending;if(dragRef.current!==drag||!p)return;
      for(const sticker of drag.nodes){sticker.classList.add('is-dragging');sticker.style.setProperty('--drag-offset-x',p.x+'px');sticker.style.setProperty('--drag-offset-y',p.y+'px');}
      const target=boardAtPoint(drag.frames,clientToBoard(p.clientX,p.clientY));
      const memberIds=drag.members.map(m=>m.id),removing=!target&&Boolean(drag.sourceOutfitId);
      setDropPreview(current=>current&&current.targetId===(target?.id??null)&&current.removing===removing?current:{targetId:target?.id??null,itemId:drag.id,itemIds:memberIds,removing});
    });
  };

  const clearDragPreview = () => {
    if(dragPreviewFrameRef.current!==null)cancelAnimationFrame(dragPreviewFrameRef.current);dragPreviewFrameRef.current=null;
    boardRef.current?.querySelectorAll<HTMLElement>('.sticker.is-dragging').forEach(sticker=>{
      sticker.classList.remove('is-dragging');
      sticker.style.removeProperty('--drag-offset-x');
      sticker.style.removeProperty('--drag-offset-y');
    });
    setDropPreview(null);
  };

  const endItemDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const kind = drag ? 'item' : 'item-resize';
    const gesture = finishGesture(event, kind);
    if (!gesture) return;
    if(drag && gesture.dragging){
      const {x:deltaX,y:deltaY}=clampGroupDelta(drag.members,(event.clientX-drag.start.x)/viewportRef.current.zoom,(event.clientY-drag.start.y)/viewportRef.current.zoom);
      const proposed=new Map(drag.members.map(origin=>[origin.id,{x: origin.x + deltaX, y: origin.y + deltaY}]));
      const movedIds=drag.members.map(member=>member.id);
      const canvas=boardRef.current?.getBoundingClientRect();
      const inside=canvas&&event.clientX>=canvas.left&&event.clientX<=canvas.right&&event.clientY>=canvas.top&&event.clientY<=canvas.bottom;
      const destination=inside?boardAtPoint(boardFrames(),clientToBoard(event.clientX,event.clientY)):undefined;
      if(!inside){clearDragPreview();dragRef.current=null;resizeRef.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);return;}
      if(destination)moveSelectedToBoard(destination.id,movedIds,proposed);
      else removeItemsFromBoards(movedIds,proposed);
    }
    clearDragPreview();
    if(!drag && resizeRef.current && gesture.dragging) {
      const resized=board.items.find(i=>i.id===resizeRef.current?.id);
      const parent=resized&&board.outfits.find(o=>o.itemIds.includes(resized.id));
      if(parent&&!parent.locked&&!parent.clipContents&&!parent.presentation?.layeredTemplate&&!parent.presentation?.visualTemplate) {
        const b=getOutfitBounds(parent,board.items,layoutHeights);
        if(b){
          const frame=resizeRef.current.parentFrame??{x:b.left,y:b.top,width:b.width,height:b.height};
          const children=b.members.map(itemRect);
          const next=children.every(c=>contains(frame,c))?frame:fitContentFrame(children,pageRect(),{top:8,right:8,bottom:8,left:8},frame);
          if(next)updateOutfit(parent.id,{customLeft:next.x,customTop:next.y,customWidth:next.width,customHeight:next.height,fitGroupedContents:true});
        }
      }
    }
    dragRef.current = null;
    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const cancelItemDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const resize = resizeRef.current;
    const kind = drag ? 'item' : 'item-resize';
    const gesture = finishGesture(event, kind);
    if (!gesture) return;
    clearDragPreview();
    if (resize && gesture.dragging) updateItem(resize.id, { scale: resize.scale, x: resize.x, y: resize.y, cardSize:resize.cardSize });
    dragRef.current = null;
    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const startItemResize = (event: React.PointerEvent<HTMLButtonElement>, item: Item, corner: ResizeState['corner']) => {
    if (event.button !== 0 || item.locked || board.locked || board.outfits.some(o => o.locked && o.itemIds.includes(item.id))) return;
    event.preventDefault();
    event.stopPropagation();
    if (!beginGesture(event, 'item-resize')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = itemRect(item);
    const parent=board.outfits.find(o=>o.itemIds.includes(item.id));
    const bounds=parent?getOutfitBounds(parent,board.items,layoutHeights):null;
    resizeRef.current = { id: item.id, startX: event.clientX, startY: event.clientY, scale: itemScale(item), corner, x: item.x, y: item.y, width: rect.width, height: rect.height, artHeight:itemArtworkHeight(item,board.outfits.find(o=>o.itemIds.includes(item.id)))*itemScale(item),cardSize:item.cardSize,parentFrame:bounds?{x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height}:undefined, zoom: viewportRef.current.zoom };
    dragRef.current = null;
    setSelectedIds((current) => current.includes(item.id) ? current : [item.id]);
  };

  const savedCanvas = () => ({ units: canvasUnits(history.board), groups: groupsOf(history.board) });
  const usableArea = () => { const canvas = boardRef.current?.getBoundingClientRect(); return canvas ? responsiveAreaRef.current(canvas) : null; };
  const shownOffsets = (): Offsets => history.arranged?.offsets ?? {};
  // Where the camera was put by the app rather than by the person, so a new window size can put it there again.
  const placedRef = useRef<{ view: Viewport; whole: boolean; } | null>(null);
  const restRef = useRef<(Rest & { board: Board }) | null>(null);
  const slideRef = useRef<{ view: Viewport; offsets: Offsets } | null>(null);
  /** Show the canvas a certain way. Whatever has to move slides there from where it was. */
  const showFrame = ({ view, offsets }: Frame, from: Viewport = viewportRef.current) => {
    slideRef.current = { view: from, offsets: shownOffsets() };
    const content = union(unitsAt(canvasUnits(history.board), offsets).map(unit => unit.rect)), area = usableArea();
    dispatchHistory({ type: 'arrange', arranged: { offsets, page: growPage(history.board.canvasSize ?? DEFAULT_CANVAS_SIZE, content, MAX_CANVAS_SIZE), room: area ? roomFor(area, view.zoom) : undefined } });
    setViewport(view);
    // A window or a note can report its size again before the page is drawn. Without this, that report
    // would see the old zoom, take it for a choice someone made, and leave boards cut off.
    viewportRef.current = view;
  };
  /** No further out than what can be used, or than it takes to see everything. */
  const leastZoom = () => {
    const area = cameraAreaRef.current, content = canvasContentRef.current;
    if (!area) return MIN_CANVAS_ZOOM;
    const everything = content ? Math.min(area.width / content.width, area.height / content.height) : 1;
    return Math.max(MIN_CANVAS_ZOOM, Math.min(everything * .9, Math.max(.1, area.width / MAX_CANVAS_SIZE.width, area.height / MAX_CANVAS_SIZE.height)));
  };
  const settleAt = (view: Viewport, anchor: PointerPosition) => {
    const area = usableArea();
    placedRef.current = restRef.current = null;
    if (!area) { setViewport(view); return; }
    cameraAreaRef.current = area;
    showFrame(settleZoom(savedCanvas(), shownOffsets(), view, area, anchor), view);
  };
  settleAtRef.current = settleAt;
  const setZoomLevel = (zoom: number) => {
    const bounds = boardRef.current?.getBoundingClientRect();
    const anchor = bounds ? { x: bounds.width / 2, y: bounds.height / 2 } : { x: 0, y: 0 };
    settleAt(zoomViewportAt(viewportRef.current, anchor, Math.max(leastZoom(), zoom)), anchor);
  };
  const zoomBy = (amount: number) => setZoomLevel(viewportRef.current.zoom * (amount > 0 ? 1.15 : 1 / 1.15));

  const canvasFitArea = (canvas: DOMRect, includeTransient = true) => {
    // A phone has no width to spare, so boards may come almost to the edges there.
    const side = onPhone() ? 8 : 24;
    let left = canvas.left + side;
    let right = canvas.right - side;
    let top = canvas.top + 24;
    let bottom = canvas.bottom - 24;
    const visible = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0;
    });
    const headers=visible('.topbar');
    const headerBottom=Math.max(canvas.top,...headers.map(e=>e.getBoundingClientRect().bottom));
    top=Math.max(top,headerBottom+8);
    // Notices float over the canvas. Start below them, unless the screen is too short to give that up.
    visible('.share-link-toast, .account-note').forEach(element=>{const below=element.getBoundingClientRect().bottom+8;if(element.matches('.share-link-toast')||canvas.bottom-below>(element.matches('.version-choice')?240:420))top=Math.max(top,below);});
    visible('.canvas-toolbar, .canvas-add, .format-toolbar')
      .forEach((element) => { bottom = Math.min(bottom, element.getBoundingClientRect().top - 8); });
    if (includeTransient) visible('.board-bulk-actions, .section-toolbar, .board-toolbar, .element-toolbar').forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.top < canvas.top + canvas.height / 2) top = Math.max(top, rect.bottom + 16);
      else bottom = Math.min(bottom, rect.top - 16);
    });
    if (includeTransient) visible('.inspector, .section-mobile-editor, .closet-drawer').forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width < canvas.width * 0.55 && rect.height > canvas.height * 0.58) {
        if (rect.left >= canvas.left + canvas.width / 2) right = Math.min(right, rect.left - 20);
        else left = Math.max(left, rect.right + 20);
      } else if (rect.bottom >= canvas.bottom - 12) bottom = Math.min(bottom, rect.top - 16);
      else if (rect.top <= canvas.top + 12) top = Math.max(top, rect.bottom + 16);
    });
    if (board.sections?.length && bottom-top>160) top+=58;
    if (right <= left + 24) { left = canvas.left + 4; right = canvas.right - 4; }
    if (bottom <= top + 24) { top = Math.max(canvas.top, Math.min(top, canvas.bottom - 28)); bottom = Math.min(canvas.bottom, Math.max(top + 24, bottom)); }
    return { left, top, right, bottom, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
  };

  const fitBounds = (bounds: { left: number; top: number; width: number; height: number }[], maxZoom: number) => {
    if (!bounds.length) return;
    const left = Math.min(...bounds.map((entry) => entry.left));
    const top = Math.min(...bounds.map((entry) => entry.top));
    const width = Math.max(1, Math.max(...bounds.map((entry) => entry.left + entry.width)) - left);
    const height = Math.max(1, Math.max(...bounds.map((entry) => entry.top + entry.height)) - top);
    const canvas = boardRef.current?.getBoundingClientRect();
    if (!canvas) return;
    const area = canvasFitArea(canvas);
    setViewport(fitCameraToRect({x:left,y:top,width,height},{x:area.left-canvas.left,y:area.top-canvas.top,width:area.width,height:area.height},compactCanvas(window.innerWidth,window.innerHeight)?Math.max(maxZoom,COMPACT_FIT_ZOOM):maxZoom));
  };

  const shownUnits = useMemo(() => canvasUnits(board), [board.items, board.outfits, board.sections, layoutHeights]);
  canvasContentRef.current = useMemo(() => union(shownUnits.map(unit => unit.rect)), [shownUnits]);
  // The dotted paper runs past every edge of the screen, so the canvas never looks fenced in.
  const paper = union([{ x: 0, y: 0, ...(board.canvasSize ?? DEFAULT_CANVAS_SIZE) }, ...(canvasContentRef.current ? [canvasContentRef.current] : [])])!;
  const besideX = window.innerWidth * 1.5 / viewport.zoom, besideY = window.innerHeight * 1.5 / viewport.zoom, dot = 29;
  const paperLeft = Math.floor((paper.x - besideX) / dot) * dot, paperTop = Math.floor((paper.y - besideY) / dot) * dot;
  const paperStyle = { '--paper-x': `${paperLeft}px`, '--paper-y': `${paperTop}px`, '--paper-width': `${Math.ceil(paper.x + paper.width + besideX - paperLeft)}px`, '--paper-height': `${Math.ceil(paper.y + paper.height + besideY - paperTop)}px` };
  const screenKind = () => onPhone() ? 'phone' as const : compactCanvas(window.innerWidth, window.innerHeight) ? 'tablet' as const : 'desktop' as const;
  const frameAll = (area: Rect, whole: boolean) => frameCanvas(savedCanvas(), area, { maxZoom: 1.2, minZoom: MIN_CANVAS_ZOOM, screen: screenKind(), whole });
  /** Everything at once with `whole`; otherwise the best first look for this screen. */
  const overviewCanvas = (whole = true) => {
    const canvas = boardRef.current?.getBoundingClientRect();
    if (!canvas) return;
    const free = canvasFitArea(canvas), frame = frameAll({ x: free.left - canvas.left, y: free.top - canvas.top, width: free.width, height: free.height }, whole);
    if (!frame) { setViewport({ x: 120, y: 64, zoom: 1 }); return; }
    restRef.current = null; placedRef.current = { view: frame.view, whole };
    showFrame(frame);
  };
  const refit = (previous: Rect, area: Rect) => {
    const now = viewportRef.current, placed = placedRef.current;
    const untouched = placed && Math.abs(placed.view.x - now.x) < 1 && Math.abs(placed.view.y - now.y) < 1 && Math.abs(placed.view.zoom - now.zoom) < .001;
    const again = untouched && !restRef.current ? frameAll(area, false) : null;
    if (!again && !(untouched && restRef.current?.board === history.board)) restRef.current = { view: now, area: previous, offsets: shownOffsets(), board: history.board };
    const held = selectedIds[0] ? board.outfits.find(outfit => outfit.itemIds.includes(selectedIds[0])) : board.outfits.find(outfit => outfit.id === selectedBoardIds[0] || outfit.id === activeOutfitId);
    const frame = again ?? settleResize(savedCanvas(), restRef.current!, area, held ? boardUnit(held.id) : selectedIds[0] ? itemUnit(selectedIds[0]) : activeSectionId ? sectionUnit(activeSectionId) : null);
    placedRef.current = { view: frame.view, whole: false };
    showFrame(frame);
  };
  refitRef.current = refit;

  // Tidy again when something grew into its neighbour, was added where there is no room for it,
  // or came back with an undo from when the window had another size.
  const unitCountRef = useRef(shownUnits.length), travelledRef = useRef(false);
  const travel = (type: 'undo' | 'redo') => { travelledRef.current = true; dispatchHistory({ type }); };
  useLayoutEffect(() => {
    const added = shownUnits.length > unitCountRef.current, arranged = isArranged(history.arranged), travelled = travelledRef.current;
    unitCountRef.current = shownUnits.length; travelledRef.current = false;
    if (canvasGestureRef.current || !(arranged || (added && screenKind() !== 'desktop'))) return;
    const area = usableArea(), content = canvasContentRef.current;
    if (!area) return;
    const room = roomFor(area, viewportRef.current.zoom), was = history.arranged?.room;
    const crowded = added && content && content.width > room.width + 1, outdated = travelled && arranged && was && (Math.abs(was.width - room.width) > 2 || Math.abs(was.height - room.height) > 2);
    if (!crowded && !outdated && !(arranged && needsTidying(canvasUnits(history.board), shownOffsets()))) return;
    showFrame(settleZoom(savedCanvas(), shownOffsets(), viewportRef.current, area, { x: area.x + area.width / 2, y: area.y + area.height / 2 }));
  }, [history.board, layoutHeights]);

  // On a phone, board titles are drawn larger wherever there is room beside and below them.
  useLayoutEffect(() => {
    const world = worldRef.current;
    if (!world || !touchScreen) return;
    const zoom = viewportRef.current.zoom, small = onPhone(), text = document.createRange();
    for (const outfit of board.outfits) {
      const frame = world.querySelector<HTMLElement>(`.outfit-frame[data-outfit-id="${CSS.escape(outfit.id)}"]`), header = frame?.querySelector<HTMLElement>('.outfit-header');
      const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
      if (!frame || !header || !bounds) continue;
      frame.style.removeProperty('--heading-bump');
      if (!small) continue;
      let words: Rect | null = null;
      const walk = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { text.selectNodeContents(walk.currentNode); const { x, y, width, height } = text.getBoundingClientRect(); if (width) words = union([...(words ? [words] : []), { x, y, width, height }]); }
      if (!words) continue;
      const { width, height } = words;
      const below = Math.min(bounds.top + bounds.height, ...bounds.members.map(item => item.y - 8)) - bounds.top - header.offsetTop;
      const bump = Math.min(1.22, (bounds.width - header.offsetLeft * 2) * zoom / width, below * zoom / height);
      if (bump > 1.02) frame.style.setProperty('--heading-bump', bump.toFixed(3));
    }
  }, [board.outfits, board.items, layoutHeights, touchScreen, userSettings, exchangeRates]);

  // Slide what moved. The canvas is already right underneath, so this can be interrupted at any time.
  useLayoutEffect(() => {
    const from = slideRef.current, world = worldRef.current;
    slideRef.current = null;
    if (!from || !world) return;
    slideUnits(canvasUnits(history.board), from, { view: viewportRef.current, offsets: shownOffsets() }, () => {
      const parents = new Map(history.board.outfits.flatMap(outfit => outfit.itemIds.map(id => [id, outfit.id] as const)));
      return [...world.querySelectorAll<HTMLElement>('[data-outfit-id], [data-item-id], [data-section-id], [data-canvas-keyboard-object^="element:"]')].map(node => {
        const { outfitId, itemId, sectionId, canvasKeyboardObject } = node.dataset;
        const parent = outfitId ?? (itemId ? parents.get(itemId) : canvasKeyboardObject?.startsWith('element:') ? canvasKeyboardObject.split(':')[1] : undefined);
        return [node, parent ? boardUnit(parent) : itemId ? itemUnit(itemId) : sectionUnit(sectionId ?? '')] as const;
      });
    });
  }, [viewport, history.arranged]);

  const openingView = () => {
    const grouped=board.outfits.length>0||Boolean(board.sections?.length);
    // Phones: loose items open two across; boards open one under the other.
    if(onPhone()&&!grouped&&showColumns()) return;
    // Everything at once, unless there is so much of it that nothing could be read.
    const all=canvasContentRef.current,area=usableArea(),first=board.outfits.find(outfit=>outfit.itemIds.length)??board.outfits[0];
    const start=first&&shownUnits.find(unit=>unit.id===boardUnit(first.id))?.rect;
    if(start&&all&&area&&!compactCanvas(window.innerWidth,window.innerHeight)&&shownUnits.length>8&&Math.min(area.width/all.width,area.height/all.height)<.3) fitBounds([{left:start.x,top:start.y,width:start.width,height:start.height}],1.2);
    else overviewCanvas(false);
  };
  openingViewRef.current = openingView;
  const responsiveAutoFitRef = useRef(false);
  useEffect(() => {
    if (board.items.length || board.outfits.length || board.sections?.length) {
      if (!responsiveAutoFitRef.current) { responsiveAutoFitRef.current = true; window.requestAnimationFrame(openingView); }
    }
  }, [board.canvasSize?.width, board.canvasSize?.height]);
  const fitCanvas = () => overviewCanvas();

  // The first thing a new visitor reads. It leaves as soon as there is anything on the canvas.
  const firstLook = (editingMode || touchScreen && devView === 'creator') && !board.locked && !board.items.length && !board.outfits.length && !board.sections?.length;
  const findable = board.items.filter((item) => !item.placeholder).map((item) => ({ id: item.id, title: item.title, brand: item.brand, board: board.outfits.find((outfit) => outfit.itemIds.includes(item.id))?.name ?? '', image: item.imageUrl ? displayedImage(item.imageUrl) : undefined }));
  const showProduct = (id: string) => {
    const item = board.items.find((candidate) => candidate.id === id);
    setIsFinding(false);
    if (!item) return;
    const outfit = board.outfits.find((candidate) => candidate.itemIds.includes(id));
    setSelectedIds([id]);
    fitBounds([{ left: item.x, top: item.y, width: itemCardWidth(item, outfit) * itemScale(item), height: itemHeight(item, layoutHeights, outfit) }], 1.25);
  };

  const zoomToSelection = () => {
    const selectedItems = board.items.filter((item) => selectedIds.includes(item.id));
    const selectedOutfits = board.outfits.filter((outfit) => selectedBoardIds.includes(outfit.id));
    const selectedSections = (board.sections ?? []).filter((section) => canvasSelection.sectionIds.includes(section.id));
    const bounds = [
      ...selectedItems.map((item) => {
        const outfit = board.outfits.find((candidate) => candidate.itemIds.includes(item.id));
        return { left: item.x, top: item.y, width: itemCardWidth(item, outfit) * itemScale(item), height: itemHeight(item, layoutHeights, outfit) };
      }),
      ...selectedOutfits.flatMap((outfit) => { const frame = getOutfitBounds(outfit, board.items, layoutHeights); return frame ? [frame] : []; }),
      ...selectedSections.map((section) => ({ left: section.x, top: section.y, width: section.width, height: section.height })),
    ];
    fitBounds(bounds, MAX_CANVAS_ZOOM);
  };

  const hasInlineEdit=Boolean(renamingOutfitId||renamingSectionId||inlineTextEdit);
  const shouldIgnoreCanvasKey = (event: React.KeyboardEvent<HTMLElement>) =>
    event.defaultPrevented || blockCanvasShortcut(event.target,document.activeElement,hasInlineEdit,event.nativeEvent.isComposing);
  const handleCanvasZoomKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (shouldIgnoreCanvasKey(event) || event.altKey) return;
    historyGroup.current++;
    if (editingMode && !event.repeat && (event.ctrlKey || event.metaKey)) {
      if (event.key.toLowerCase()==='c' && selectedIds.length) {event.preventDefault();copySelection(selectedIds);return;}
      if (event.key.toLowerCase()==='x' && selectedIds.length) {event.preventDefault();copySelection(selectedIds,true);return;}
      if (event.key.toLowerCase()==='v' && clipboard) {event.preventDefault();applyClipboard(clientToBoard(window.innerWidth/2,window.innerHeight/2));return;}
    }
    if (event.ctrlKey || event.metaKey) {
      if (!accessibleSurfaceOpen && devView !== 'visitor' && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        travel(event.shiftKey ? 'redo' : 'undo');
        clearCanvasSelection();
      }
      return;
    }
    if(event.key==='Escape' && (clipboard?.cut||itemMenu||selectionMenu||quickAdd||boardMenu)){
      event.preventDefault();setClipboard(c=>c?.cut?null:c);setItemMenu(null);setSelectionMenu(null);setBoardMenu(null);setQuickAdd(null);return;
    }
    if (event.key === '+' || (event.key === '=' && event.shiftKey)) { event.preventDefault(); zoomBy(1); }
    else if (event.key === '-') { event.preventDefault(); zoomBy(-1); }
    else if (event.key === '0') { event.preventDefault(); setZoomLevel(1); }
    else if (event.key === '1') { event.preventDefault(); fitCanvas(); }
  };

  const rememberOutsideSurfaceFocus = (event: React.FocusEvent<HTMLElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && !target.closest('[aria-modal="true"], .saved-collections-panel, .template-gallery, .closet-drawer, .share-link-toast')) {
      lastOutsideSurfaceFocusRef.current = target;
    }
  };

  const rememberOutsideSurfacePointer = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.closest('[aria-modal="true"], .saved-collections-panel, .template-gallery, .closet-drawer, .share-link-toast, .inspector')) return;
    const control = target.closest<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (control) lastOutsideSurfaceFocusRef.current = control;
  };

  const handleAccessibleSurfaceKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && (accessibleSurfaceOpen || Boolean(lastShareLink) || inspectorOpen)) {
      event.preventDefault();
      event.stopPropagation();
      const visibleModals = Array.from(appShellRef.current?.querySelectorAll<HTMLElement>('[aria-modal="true"]') ?? [])
        .filter((element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'; });
      const topModal = visibleModals.at(-1);
      if (topModal?.classList.contains('cura-share-panel')) setSharePanelOpen(false);
      else if (topModal?.classList.contains('price-check-modal')) setPriceCheck(null);
      else if (topModal?.classList.contains('repeated-modal')) setRepeatedItemId(null);
      else if (topModal?.classList.contains('budget-modal')) setBudgetEditorId(null);
      else if (topModal?.classList.contains('sizing-modal')) closeSizingEditor();
      else if (topModal?.classList.contains('settings-modal')) setIsSettingsOpen(false);
      else if (topModal?.classList.contains('saved-collections-panel')) setIsSavedCollectionsOpen(false);
      else if (topModal?.classList.contains('template-gallery')) setTemplatePickerOpen(false);
      else if (topModal?.classList.contains('shared-collection-view')) { setSharedCollection(null); setSharedSelectedIds([]); }
      else if (topModal?.classList.contains('delete-confirmation')) setDeletionRequest(null);
      else if (topModal?.classList.contains('placeholder-replace-modal')) setReplacingPlaceholderId(null);
      else if (quotaPrompt) setQuotaPrompt(null);
      else if (topModal?.classList.contains('add-modal')) setIsAdding(false);
      else if (topModal?.getAttribute('role') === 'alertdialog') setDeletionRequest(null);
      else if (topModal) setQuotaPrompt(null);
      else if (sharedCollection) { setSharedCollection(null); setSharedSelectedIds([]); }
      else if (imagePicker) setImagePicker(null);
      else if (imageIntentPicker) setImageIntentPicker(null);
      else if (pieceSearchReview) setPieceSearchReview(null);
      else if (matchPicker) setMatchPicker(null);
      else if (deletionRequest) setDeletionRequest(null);
      else if (budgetEditorId) setBudgetEditorId(null);
      else if (replacingPlaceholderId) setReplacingPlaceholderId(null);
      else if (isAdding) setIsAdding(false);
      else if (isSizingOpen) closeSizingEditor();
      else if (isSettingsOpen) setIsSettingsOpen(false);
      else if (templatePickerOpen) setTemplatePickerOpen(false);
      else if (isSavedCollectionsOpen) setIsSavedCollectionsOpen(false);
      else if (isClosetOpen) setIsClosetOpen(false);
      else if (lastShareLink) closeShareToast();
      else if (inspectorOpen) closeInspectorSurface();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = Array.from(appShellRef.current?.querySelectorAll<HTMLElement>('[aria-modal="true"]') ?? [])
      .filter((element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'; })
      .at(-1);
    if (!dialog) return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
      .filter((control) => control.getClientRects().length > 0);
    if (!controls.length) { event.preventDefault(); dialog.focus(); return; }
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  };

  const outfitTotals = useMemo(() => new Map(board.outfits.map((outfit) => [
    outfit.id, board.items.filter((item) => outfit.itemIds.includes(item.id)),
  ])), [board]);

  const totalSummary = useMemo(() => priceSummary(board.items, userSettings.preferredCurrency, exchangeRates), [board.items, userSettings.preferredCurrency, exchangeRates]);
  const clearEntireBoard = () => {
    window.localStorage.removeItem(boardKey);
    retiredStorageKeys.forEach((key) => window.localStorage.removeItem(key));
    setBoard({ items: [], outfits: [] });
    setSelectedIds([]);
    setActiveOutfitId(null);
    setSelectedBoardIds([]);
    setBoardSelectionOpen(false);
    setSelectedBoardElement(null);
    setItemDetailsOpenId(null);
    setAlternativeItemId(null);
    setIsClosetOpen(false);
    setConfirmClearBoard(false);
    setIsSettingsOpen(false);
  };

  const startEditing = () => {
    if (account?.readOnly) { account.onSignIn(); return; }
    setEditingMode(true);
    if (!readStored(touchTipKey)) { writeStored(touchTipKey, '1'); showCanvasNotice(touchTip, 5200); }
    else announceCanvasAction('Editing');
  };
  const stopEditing = () => {
    clearCanvasSelection(); dismissContextMenus();
    setQuickAdd(null); setQuickAddUrl(''); setQuickAddError(''); setInlineTextEdit(null);
    setMultiSelectMode(false);
    setEditingMode(false);
    announceCanvasAction('Viewing. Nothing can be moved by accident.');
  };
  const publishCollection = async () => {
    if(editingMode||devView==='creator'){setSharePanelOpen(true);return;}
    const ownerId = localOwnerId();
    const title = board.outfits[0]?.name || 'My Cura collection';
    const collection: SharedCollection<Board> = createSharedCollection(history.board, title, ownerId);
    const collections = loadSharedCollections();
    collections[collection.id] = collection;
    writeStored(sharedCollectionsKey, JSON.stringify(collections));
    const link = `${window.location.origin}${window.location.pathname}?collection=${encodeURIComponent(collection.id)}`;
    setItemMenu(null);setBoardMenu(null);setSelectionMenu(null);setQuickAdd(null);setItemDetailsOpenId(null);setActiveOutfitId(null);setSelectedBoardElement(null);setBoardElementInspectorOpen(false);
    setLastShareLink(link);
    try {
      await navigator.clipboard.writeText(link);
      setProcessingLabel('Local preview link copied — available on this browser only.');
      window.setTimeout(() => setProcessingLabel(null), 1800);
    } catch {
      setProcessingLabel('Local preview link ready; works only on this browser.');
    }
  };

  const saveActiveCollection = () => {
    if (!sharedCollection) return;
    setSavedCollections((references) => {
      const next = saveCollectionReference(sharedCollection, references);
      writeStored(sharedIntentKey, JSON.stringify(sharedIntentFor(sharedCollection.id, 'save', next)));
      return next;
    });
  };

  const copySharedItems = () => {
    if (!sharedCollection || !sharedSelectedIds.length) return;
    const selected = new Set(sharedSelectedIds);
    setBoard((current) => copyItemsToCanvas(current, sharedCollection.canvas.items.filter((item) => selected.has(item.id))));
    setSharedSelectedIds([]);
    window.localStorage.removeItem(sharedIntentKey);
  };

  const copySharedBoard = (outfitId: string) => {
    if (!sharedCollection) return;
    setBoard((current) => copyBoardToCanvas(current, sharedCollection.canvas, outfitId));
    window.localStorage.removeItem(sharedIntentKey);
  };

  const makeSharedEditable = () => {
    if (!sharedCollection) return;
    if (board.items.length || board.outfits.length) { const ok=window.confirm('Open an editable copy? Your current canvas will be backed up on this device.'); if(!ok)return; try{window.localStorage.setItem(storageKey+':before-shared-copy',JSON.stringify(board));}catch{announceCanvasAction('Backup failed. Your canvas was not replaced.');return;} }
    writeStored(sharedIntentKey, JSON.stringify(sharedIntentFor(sharedCollection.id, 'editable-copy', savedCollections)));
    setBoard(makeEditableCopy(sharedCollection.canvas, localOwnerId(), sharedCollection.id));
    setSelectedBoardIds([]);
    setBoardSelectionOpen(false);
    setSharedCollection(null);
    setSharedSelectedIds([]);
    window.localStorage.removeItem(sharedIntentKey);
  };

  const startFreshFromShared = () => {
    if (sharedCollection) writeStored(sharedIntentKey, JSON.stringify(sharedIntentFor(sharedCollection.id, 'start-fresh', savedCollections)));
    setBoard({ items: [], outfits: [], collectionId: crypto.randomUUID(), ownerId: localOwnerId(), sourceCollectionId: undefined });
    setSelectedBoardIds([]);
    setBoardSelectionOpen(false);
    setSharedCollection(null);
    setSharedSelectedIds([]);
    window.localStorage.removeItem(sharedIntentKey);
  };

  const openSavedCollection = (reference: SavedCollectionReference) => {
    const collection = loadSharedCollections()[reference.sharedCollectionId];
    if (!collection) return;
    setSharedCollection(collection);
    setSharedSelectedIds([]);
    setIsSavedCollectionsOpen(false);
  };

  const continueWithFreeAccount = () => {
    const pendingUrl = quotaPrompt?.pendingUrl ?? importQuota.pendingUrl ?? '';
    setImportQuota((current) => registerFreeAccount({ ...current, pendingUrl }));
    setQuotaPrompt(null);
    if (pendingUrl) {
      setDraft((current) => ({ ...current, sourceUrl: pendingUrl }));
      openAddLink();
    }
  };

  const pasteLinkFromClipboard = async () => {
    const field = document.querySelector<HTMLInputElement>('.add-modal .primary-link-field input');
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard reading is unavailable');
      const text = await navigator.clipboard.readText();
      const value = text.trim().replace(/\s+/g,' ');
      if (value) setDraft((current) => ({ ...current, sourceUrl: value }));
      else {
        field?.focus();
        setProcessingLabel('Paste the copied link directly into the field.');
        window.setTimeout(() => setProcessingLabel(null), 3200);
      }
    } catch {
      field?.focus({ preventScroll: true });
      setProcessingLabel('If iOS does not fill it automatically, touch and hold the field and tap Paste.');
      window.setTimeout(() => setProcessingLabel(null), 3600);
    }
  };

  const switchDevelopmentView = (next: 'creator' | 'visitor') => {
    if (!devToolsEnabled || devViewRef.current === next) return;
    if (devViewRef.current === 'creator' && next === 'visitor') {
      creatorBoardRef.current = structuredClone(history.board);
      visitorSnapshotRef.current = visitorBoardSnapshot(history.board);
    }
    clearCanvasSelection(); setClipboard(null); setInlineTextEdit(null); setTextMenu(null); setTemplatePickerOpen(false); setIsClosetOpen(false); setIsSavedCollectionsOpen(false); setSharedCollection(null); setIsAdding(false); setIsSettingsOpen(false); setItemMenu(null); setBoardMenu(null);
    devViewRef.current = next; setDevView(next); setEditingMode(next === 'creator');
    if (next === 'creator' && creatorBoardRef.current) commitBoard(structuredClone(creatorBoardRef.current));
    if (next === 'visitor' && visitorSnapshotRef.current) commitBoard(structuredClone(visitorSnapshotRef.current));
  };
  const customizeDevelopmentSnapshot = () => {
    if (!visitorSnapshotRef.current) return;
    devViewRef.current = 'customizing'; setDevView('customizing');
    commitBoard(makeEditableCopy(structuredClone(visitorSnapshotRef.current), 'dev-temporary-visitor', 'dev-preview-snapshot')); setEditingMode(true); clearCanvasSelection();
  };

  const dismissContextMenus=()=>{setItemMenu(null);setBoardMenu(null);setSelectionMenu(null);setTextMenu(null);};
  const cancelInterruptedGesture=()=>{
    const pointerIds=[...touchPointersRef.current.keys()];
    clearLongPress();longPressTriggeredRef.current=false;
    if(outfitResizeRef.current)restoreBoardResizePreview(outfitResizeRef.current);
    if(dragRef.current)clearDragPreview();
    if(resizeRef.current){const r=resizeRef.current;updateItem(r.id,{x:r.x,y:r.y,scale:r.scale,cardSize:r.cardSize});}
    flushPinchFrame();flushPanFrame();
    if(wheelFrameRef.current!==null)cancelAnimationFrame(wheelFrameRef.current);
    if(wheelCommitTimerRef.current!==null)clearTimeout(wheelCommitTimerRef.current);
    wheelFrameRef.current=null;wheelCommitTimerRef.current=null;pendingWheelZoomRef.current=null;wheelPanRef.current={x:0,y:0};
    if(selectionFrameRef.current!==null)cancelAnimationFrame(selectionFrameRef.current);selectionFrameRef.current=null;
    touchPointersRef.current.clear();pinchGestureRef.current=null;canvasGestureRef.current=null;selectionRef.current=null;panRef.current=null;
    dragRef.current=null;resizeRef.current=null;outfitResizeRef.current=null;outfitDragRef.current=null;sectionDragRef.current=null;sectionResizeRef.current=null;boardElementDragRef.current=null;boardElementResizeRef.current=null;
    itemMovedRef.current=false;productTapRef.current=null;setSelectionBox(null);setIsPanning(false);setViewport(viewportRef.current);
    for(const id of pointerIds)try{if(boardRef.current?.hasPointerCapture(id))boardRef.current.releasePointerCapture(id);}catch{}
  };
  const interruptedGestureRef=useRef(cancelInterruptedGesture);interruptedGestureRef.current=cancelInterruptedGesture;
  useEffect(()=>{const interrupt=()=>interruptedGestureRef.current();const hidden=()=>{if(document.visibilityState==='hidden')interrupt();};
    window.addEventListener('blur',interrupt);window.addEventListener('orientationchange',interrupt);window.addEventListener('pagehide',interrupt);document.addEventListener('visibilitychange',hidden);
    return()=>{window.removeEventListener('blur',interrupt);window.removeEventListener('orientationchange',interrupt);window.removeEventListener('pagehide',interrupt);document.removeEventListener('visibilitychange',hidden);};
  },[]);
  const contextSheetGrip=()=>contextInput==='touch'&&<button type="button" className="context-sheet-grip" aria-label="Dismiss actions" onClick={dismissContextMenus} onPointerDown={event=>{sheetSwipeRef.current={id:event.pointerId,y:event.clientY};event.currentTarget.setPointerCapture(event.pointerId);}} onPointerUp={event=>{const press=sheetSwipeRef.current;sheetSwipeRef.current=null;if(press?.id===event.pointerId&&event.clientY-press.y>45)dismissContextMenus();}} onPointerCancel={()=>sheetSwipeRef.current=null}><span aria-hidden="true"/></button>;
  return (
    <main data-context-input={contextInput} data-share-open={Boolean(lastShareLink)} className={`app-shell ${devView === 'visitor' ? `dev-visitor-view ${account?.readOnly ? 'is-own' : ''}` : devView === 'customizing' ? 'dev-temporary-copy' : ''}`} ref={appShellRef} onPointerDownCapture={(event) => { const edit=titleEditRef.current; if(edit&&event.target!==outfitTitleInputRef.current)finishOutfitRename(edit.id,true); historyGroup.current++; rememberOutsideSurfacePointer(event); }} onFocusCapture={rememberOutsideSurfaceFocus} onKeyDownCapture={(event) => { if (hasInlineEdit && event.key !== 'Tab') return; if (devView === 'visitor' && !(event.target instanceof Element && (event.target.closest('.development-view-switch, .visitor-product-links, .visitor-preview-note, .canvas-toolbar') || (event.key === 'Enter' && event.target.closest('.sticker'))))) { handleCanvasZoomKeyDown(event); event.stopPropagation(); if (event.key !== 'Tab') event.preventDefault(); return; } handleAccessibleSurfaceKeyDown(event); if (!event.defaultPrevented) handleCanvasZoomKeyDown(event); }}>
      <h1 className="sr-only">Cura shopping canvas</h1>
      {devToolsEnabled && <div className="development-view-switch" role="group" aria-label="Development role preview">
        <span>Dev view</span><button type="button" aria-pressed={devView === 'creator'} onClick={() => switchDevelopmentView('creator')}>Creator</button><button type="button" aria-pressed={devView !== 'creator'} onClick={() => switchDevelopmentView('visitor')}>Visitor</button>
        {devView === 'visitor' && <button type="button" className="customize-preview" onClick={customizeDevelopmentSnapshot}>Customize</button>}
        {devView === 'customizing' && <><small>Temporary copy · not saved</small><button type="button" onClick={() => switchDevelopmentView('visitor')}>Reset copy</button></>}
      </div>}
      {devView === 'visitor' && !account?.readOnly && <div className="visitor-preview-note">Visitor view {board.items.length > 0 && <span>Open a product to shop its link.</span>}{devToolsEnabled && <button type="button" onClick={() => switchDevelopmentView('creator')}>Edit mode</button>}</div>}
      {(devView === 'visitor' || touchScreen && !editingMode) && <nav className={`visitor-product-links ${touchScreen ? 'sr-only' : ''}`} aria-label="Shop board products">{board.items.filter((item) => productLink(item.sourceUrl)).map((item) => <a key={item.id} href={productLink(item.sourceUrl)} target="_blank" rel="noreferrer">{item.title} ↗</a>)}</nav>}
      <header className={`topbar ${firstLook ? 'is-first-look' : ''} ${boughtItems.length || savedCollections.length + savedLinks.length ? '' : 'has-nothing-kept'}`}>
        <div className="topbar-inner">
          <div className={`wordmark ${account ? 'has-canvas-menu' : ''}`}><span>cura</span>{account ? account.menu : <><i /> shopping canvas</>}</div>
          <span className={`editing-mode-indicator ${editingMode ? 'is-editing' : ''}`} role="status">{editingMode ? 'Editing' : 'Viewing'}</span>
          <nav id="cura-workspace-actions" className="topbar-actions" aria-label="Canvas and workspace actions">
            <div className="topbar-workspace-group" role="group" aria-label="Workspace actions">
              <button type="button" className="nav-tab new-board-button" onClick={() => createNewBoard()}>New board</button>
              <button type="button" className="nav-tab topbar-medium-action" onClick={() => { void publishCollection(); }}>Share</button>
            </div>
            <div className="topbar-collections-group" aria-label="Collection views">
              <button type="button" aria-label={`My Purchases (${boughtItems.length})`} aria-pressed={isClosetOpen} className={`nav-tab topbar-wide-action ${isClosetOpen ? 'is-active' : ''}`} onClick={() => { setTemplatePickerOpen(false); setIsSavedCollectionsOpen(false); setIsClosetOpen((current) => !current); }}><span className="nav-full-label">My Purchases</span><span className="nav-compact-label">Purchases</span><span className="nav-count">({boughtItems.length})</span></button>
              <button type="button" aria-label={`Saved Collections (${savedCollections.length + savedLinks.length})`} aria-pressed={isSavedCollectionsOpen} className={`nav-tab topbar-wide-action ${isSavedCollectionsOpen ? 'is-active' : ''}`} onClick={() => { setTemplatePickerOpen(false); setIsClosetOpen(false); setIsSavedCollectionsOpen((current) => !current); }}><span className="nav-full-label">Saved Collections</span><span className="nav-compact-label">Saved</span><span className="nav-count">({savedCollections.length + savedLinks.length})</span></button>
            </div>
          </nav>
          {!(firstLook && touchScreen) && <div className="board-total" aria-label={`Total ${totalSummary.value}, ${totalSummary.missing} item${totalSummary.missing === 1 ? '' : 's'} missing price`}>
            <strong>{totalSummary.value === noPrice ? 'No prices yet' : <>{totalSummary.value} <span>total</span></>}</strong>
            {totalSummary.conversionMissing && <small>Original currencies shown</small>}
            {totalSummary.missing > 0 && <small title="Some products do not have a verified price yet">{totalSummary.missing} {totalSummary.missing === 1 ? 'item' : 'items'} missing price</small>}
          </div>}
          {editingMode&&<button type="button" className="nav-tab canvas-view-lock" aria-pressed={Boolean(board.locked)} onClick={()=>setBoard(c=>({...c,locked:!c.locked}))}>{board.locked?'Unlock canvas':'Lock canvas'}</button>}
          {account?.button}
          <button type="button" className="settings-icon-button" aria-label="Settings" title="Settings" onClick={() => setIsSettingsOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z" />
              <path d="m19.4 15 .04.03a1.7 1.7 0 0 1-2.4 2.4l-.03-.04a1.7 1.7 0 0 0-2.9 1.2v.1a1.7 1.7 0 0 1-3.4 0v-.06a1.7 1.7 0 0 0-2.9-1.2l-.04.04a1.7 1.7 0 1 1-2.4-2.4l.04-.03a1.7 1.7 0 0 0-1.2-2.9h-.1a1.7 1.7 0 0 1 0-3.4h.06a1.7 1.7 0 0 0 1.2-2.9l-.04-.04a1.7 1.7 0 1 1 2.4-2.4l.03.04a1.7 1.7 0 0 0 2.9-1.2v-.1a1.7 1.7 0 0 1 3.4 0v.06a1.7 1.7 0 0 0 2.9 1.2l.04-.04a1.7 1.7 0 1 1 2.4 2.4l-.04.03a1.7 1.7 0 0 0 1.2 2.9h.1a1.7 1.7 0 0 1 0 3.4h-.06a1.7 1.7 0 0 0-1.2 2.9Z" />
            </svg>
          </button>
        </div>
      </header>
      {account?.notes}

      {sharePanelOpen&&<SharePanel authHeader={account?.authHeader} title={board.outfits[0]?.name||'My Cura collection'} boards={board.outfits} items={board.items.filter(i=>!i.placeholder)} build={p=>publicSnapshot(history.board,p,layoutHeights,userSettings.preferredCurrency,userSettings.convertItemPrices,exchangeRates)} onClose={()=>setSharePanelOpen(false)}/>}
      {lastShareLink && <div ref={shareStripRef} className="share-link-toast" role="group" aria-label="Share preview"><label htmlFor="share-preview-url">Local preview link (this browser only)</label><input id="share-preview-url" type="url" autoComplete="off" readOnly value={lastShareLink} onFocus={(event) => event.currentTarget.select()} /><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(lastShareLink);announceCanvasAction('Preview link copied.');}catch{document.getElementById('share-preview-url')?.focus();announceCanvasAction('Select and copy the preview link manually.');}}}>Copy link</button><button type="button" autoFocus onClick={closeShareToast}>Done</button></div>}

      {TEMPLATES_ON && templatePickerOpen && <Suspense fallback={null}><TemplatePicker onClose={() => setTemplatePickerOpen(false)} onUse={id => void addTemplate(id)} /></Suspense>}
      {repeatedItemId && (() => {
        const item = board.items.find(entry => entry.id === repeatedItemId);
        if (!item) return null;
        const home = board.outfits.find(outfit => outfit.itemIds.includes(item.id));
        return <div className="modal-backdrop" role="presentation" onPointerDown={event => { if (event.target === event.currentTarget) setRepeatedItemId(null); }}>
          <section className="add-modal repeated-modal" role="dialog" aria-modal="true" aria-labelledby="repeated-title">
            <div className="modal-heading"><div><span className="eyebrow">ALREADY SAVED</span><h2 id="repeated-title">You have this one</h2></div><button type="button" onClick={() => setRepeatedItemId(null)} aria-label="Close">×</button></div>
            <p className="modal-note">“{cardProductTitle(item)}” is already {home ? `in ${home.name}` : 'on your canvas'}. If you add it again, both count in your totals.</p>
            <div className="delete-confirmation-actions"><button type="button" onClick={() => setRepeatedItemId(null)}>Keep one</button><button type="button" className="submit-button" onClick={() => { setRepeatedItemId(null); duplicateItem(item); }}>Add it again</button></div>
          </section>
        </div>;
      })()}
      {priceCheck && (() => {
        const item = board.items.find(entry => entry.id === priceCheck.itemId);
        if (!item || item.price === null) return null;
        const { state } = priceCheck, saved = item.price;
        const change = state === 'found' && priceCheck.currency === item.currency && priceCheck.price !== undefined ? Math.round((priceCheck.price - saved) * 100) / 100 : 0;
        const heading = state === 'looking' ? 'Looking…' : state === 'same' ? 'Same price' : state === 'wait' ? 'Checked not long ago' : state === 'missing' ? 'No price found' : change < 0 ? 'The price went down' : change > 0 ? 'The price went up' : 'The price changed';
        const note = state === 'looking' ? 'Asking the store. This can take a few seconds.'
          : state === 'missing' ? 'The store did not give a clear price. Your saved price is unchanged.'
          : state === 'wait' ? `You can check this one again in ${priceCheck.minutes} minute${priceCheck.minutes === 1 ? '' : 's'}.`
          : state === 'same' ? 'Nothing to change.'
          : change ? `${itemMoney(Math.abs(change), item.currency)} ${change < 0 ? 'less' : 'more'} than on your canvas. Check that the colour and size match.`
          : 'The store answered in another currency. Check that it is the right store page.';
        return <div className="modal-backdrop" role="presentation" onPointerDown={event => { if (event.target === event.currentTarget) setPriceCheck(null); }}>
          <section className="add-modal price-check-modal" role="dialog" aria-modal="true" aria-labelledby="price-check-title">
            <div className="modal-heading"><div><span className="eyebrow">CHECK PRICE</span><h2 id="price-check-title">{heading}</h2></div><button type="button" onClick={() => setPriceCheck(null)} aria-label="Close">×</button></div>
            <p className="modal-note">{cardProductTitle(item)}</p>
            <dl className="price-compare">
              {item.firstPrice && <div><dt>First saved</dt><dd>{itemMoney(item.firstPrice.price, item.firstPrice.currency)}</dd></div>}
              <div><dt>On your canvas</dt><dd>{itemMoney(saved, item.currency)}</dd></div>
              {(state === 'found' || state === 'same') && <div className="is-new"><dt>Store today</dt><dd>{itemMoney(priceCheck.price!, priceCheck.currency!)}</dd></div>}
            </dl>
            <p className="modal-note" role="status">{note}</p>
            <div className="delete-confirmation-actions"><button type="button" onClick={() => setPriceCheck(null)}>{state === 'found' ? 'Keep my price' : 'Close'}</button>{state === 'found' && <button type="button" className="submit-button" onClick={acceptFoundPrice}>Use the new price</button>}</div>
          </section>
        </div>;
      })()}

      {quotaPrompt && <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setQuotaPrompt(null); }}>
        <section className="add-modal" role="dialog" aria-modal="true" aria-labelledby="quota-title" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">AUTOMATIC IMPORTS</span><h2 id="quota-title">{quotaPrompt.reason === 'signup-required' ? 'You’ve used your 10 guest imports' : 'Monthly automatic imports used'}</h2></div><button type="button" onClick={() => setQuotaPrompt(null)} aria-label="Close">×</button></div>
          <p className="modal-note">{quotaPrompt.reason === 'signup-required' ? 'Sign up free for 30 a month. You can still add products by hand without an account.' : "You've used your 30 automatic imports for this month. You can still add products by hand."}{quotaPrompt.waiting ? ` ${quotaPrompt.waiting === 1 ? 'One link was' : `${quotaPrompt.waiting} links were`} not added yet.${quotaPrompt.reason === 'signup-required' ? ' Sign in and they will be ready to add.' : ''}` : ''}</p>
          {quotaPrompt.reason === 'signup-required' && <button className="submit-button" type="button" onClick={() => { setQuotaPrompt(null); if (account) account.onSignIn(); else continueWithFreeAccount(); }}>{account ? 'Sign in or sign up' : 'Keep going'}</button>}
        </section>
      </div>}

      {isSavedCollectionsOpen && <div className="saved-collections-panel" role="dialog" aria-modal="true" aria-labelledby="saved-collections-title" tabIndex={-1}>
        <div><strong id="saved-collections-title">Saved collections</strong><button type="button" onClick={() => setIsSavedCollectionsOpen(false)} aria-label="Close saved collections">×</button></div>
        {savedCollections.map((reference) => <button type="button" key={reference.sharedCollectionId} onClick={() => openSavedCollection(reference)}><strong>{reference.title}</strong><small>Original collection · saved {new Date(reference.savedAt).toLocaleDateString()}</small></button>)}
        {savedLinks.map(link => <div className="saved-link" key={link.id}><a href={`/?share=${link.id}`}><strong>{link.title}</strong><small>{link.owner && link.owner !== 'Someone' ? `Shared by ${link.owner} · ` : ''}saved {new Date(link.savedAt).toLocaleDateString()}</small></a><button type="button" aria-label={`Remove ${link.title}`} onClick={() => { if (account) account.onForgetLink(link.id); else removeSavedLink(link.id); setSavedLinks(links => links.filter(entry => entry.id !== link.id)); }}>Remove</button></div>)}
        {!savedCollections.length && !savedLinks.length && <p>Open a board someone shared and press Save link. It then waits for you here.</p>}
      </div>}

      {sharedCollection && <div className="modal-backdrop shared-collection-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) { setSharedCollection(null); setSharedSelectedIds([]); } }}>
        <section className="shared-collection-view" role="dialog" aria-modal="true" aria-label={`Shared collection ${sharedCollection.title}`}>
          <div className="shared-collection-heading"><div><span className="eyebrow">SHARED COLLECTION</span><h2>{sharedCollection.title}</h2><small>View the original, save a reference, or reuse resolved products without importing them again.</small></div><button type="button" onClick={() => { setSharedCollection(null); setSharedSelectedIds([]); }} aria-label="Close shared collection">×</button></div>
          <div className="shared-collection-actions">
            <button type="button" onClick={saveActiveCollection}>{savedCollections.some((reference) => reference.sharedCollectionId === sharedCollection.id) ? '♥ Collection saved' : '♡ Save collection'}</button>
            <button type="button" onClick={makeSharedEditable}>Make editable copy</button>
            <button type="button" onClick={startFreshFromShared}>Start fresh</button>
          </div>
          <div className="shared-copy-grid">
            <section><div className="shared-section-heading"><strong>Products</strong>{sharedSelectedIds.length > 0 && <button type="button" onClick={copySharedItems}>Copy {sharedSelectedIds.length === 1 ? 'item' : `${sharedSelectedIds.length} items`} to my canvas</button>}</div>
              <div className="shared-product-list">{sharedCollection.canvas.items.map((item) => <div key={item.id}><label className={sharedSelectedIds.includes(item.id) ? 'is-selected' : ''}><input type="checkbox" checked={sharedSelectedIds.includes(item.id)} onChange={() => setSharedSelectedIds((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])} /><img src={item.imageUrl ? displayedImage(item.imageUrl) : productPlaceholder(item.title)} alt="" /><span><strong>{item.title}</strong><small>{item.brand}</small></span></label></div>)}</div>
            </section>
            <section><div className="shared-section-heading"><strong>Boards</strong></div><div className="shared-board-list">{sharedCollection.canvas.outfits.map((outfit) => <div key={outfit.id}><span><strong>{outfit.name}</strong><small>{outfit.itemIds.length} {outfit.itemIds.length === 1 ? 'item' : 'items'}</small></span><button type="button" onClick={() => copySharedBoard(outfit.id)}>Copy board to my canvas</button></div>)}</div></section>
          </div>
        </section>
      </div>}


      <section
        ref={boardRef}
        className={`board ${isPanning ? 'is-panning' : ''} ${navigationMode ? 'navigation-mode' : ''} ${!board.items.length && !board.outfits.length && !board.sections?.length ? 'is-empty' : ''}`}
        onPointerDownCapture={handleCanvasPointerDownCapture}
        onPointerMoveCapture={handleCanvasPointerMoveCapture}
        onPointerUpCapture={handleCanvasPointerUpCapture}
        onPointerCancelCapture={handleCanvasPointerUpCapture}
        onClickCapture={handleCanvasClickCapture}
        onPointerDown={handleBoardPointerDown}
        onPointerMove={handleBoardPointerMove}
        onPointerUp={endBoardPointer}
        onPointerCancel={cancelBoardPointer}
        onLostPointerCapture={cancelBoardPointer}
        onDragOver={event=>{event.preventDefault();if(editingMode&&!board.locked)setExternalDropTarget(boardAtPoint(boardFrames(),clientToBoard(event.clientX,event.clientY))?.id??null);}}
        onDragLeave={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setExternalDropTarget(null);}}
        onDrop={handleDrop}
        onContextMenuCapture={openQuickAdd}
        tabIndex={canvasObjectTabStop ? -1 : 0}
        aria-label="Shopping canvas"
        onKeyDown={(event) => {
          if (shouldIgnoreCanvasKey(event)) return;
          if (event.key === 'Escape') { event.preventDefault(); clearCanvasSelection(); }
          else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') { event.preventDefault(); setCanvasSelection({ itemIds: board.items.map((item) => item.id), boardIds: [], sectionIds: [] }); }
          else if (!event.defaultPrevented && (event.key === 'Delete' || event.key === 'Backspace') && (selectedIds.length||validSelectedBoardIds.length)) { event.preventDefault(); requestDeleteCanvasSelection(); }
          else if (event.target === event.currentTarget && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            const firstObject = event.currentTarget.querySelector<HTMLElement>('[data-canvas-keyboard-object]');
            if (firstObject) { event.preventDefault(); firstObject.focus({ preventScroll: true }); }
          }
        }}
      >
        {firstLook && <div className="first-look" onPointerDownCapture={(event) => { if (event.target instanceof Element && event.target.closest('a, button')) event.stopPropagation(); }}>
          <h2>Everything you want to buy, in one place.</h2>
          <ol><li><b>Paste</b> a product link</li><li><b>Arrange</b> it on a board</li><li><b>See</b> what it all costs</li></ol>
          <div><button type="button" onClick={openAddLink}>Add your first product</button>{touchScreen && <button type="button" className="quiet" onClick={() => createNewBoard()}>New board</button>}<a href="/help.html" target="_blank" rel="noopener">How it works</a></div>
        </div>}
        <div className={`canvas-background-hint ${board.items.length ? 'has-content' : ''} ${firstLook ? 'is-below' : ''}`} aria-hidden="true">
          <strong className="hint-mouse">Paste a link (Cmd/Ctrl + V) or drag one in to add to your board</strong>
          <strong className="hint-touch">Tap + Add to paste a product link</strong>
          <span className="hint-mouse">Drag to pan <i>•</i> Scroll to zoom</span>
          <span className="hint-touch">Drag to move <i>•</i> Pinch to zoom</span>
        </div>
        <div ref={worldRef} className="world" onPointerDownCapture={(event) => { if (devView === 'visitor' && event.pointerType !== 'touch') event.stopPropagation(); }}
          onClickCapture={(event) => { if (devView === 'visitor' && !(event.target instanceof Element && event.target.closest('.sticker'))) event.stopPropagation(); }}
          onDoubleClickCapture={(event) => { if (devView === 'visitor' && !(event.target instanceof Element && event.target.closest('.sticker'))) event.stopPropagation(); }}
          onContextMenuCapture={(event) => { if (devView === 'visitor') { event.preventDefault(); event.stopPropagation(); } }} style={{ width: board.canvasSize?.width ?? DEFAULT_CANVAS_SIZE.width, height: board.canvasSize?.height ?? DEFAULT_CANVAS_SIZE.height, transform: 'translate3d(var(--world-x), var(--world-y), 0) scale(var(--world-zoom))', '--world-x': `${viewport.x}px`, '--world-y': `${viewport.y}px`, '--world-zoom': viewport.zoom, ...paperStyle } as CSSProperties}>
          {(board.sections ?? []).map((section) => <div key={section.id}
            data-section-id={section.id}
            className={`canvas-section section-style-${section.style} ${activeSectionId === section.id ? 'is-active' : ''}`}
            style={{ left: section.x, top: section.y, width: section.width, height: section.height }}
            role="group" tabIndex={canvasObjectTabStop === `section:${section.id}` ? 0 : -1} data-canvas-keyboard-object={`section:${section.id}`} aria-describedby="canvas-keyboard-help" aria-label={`Section ${section.title}`}
            onClick={(event) => { if (event.target === event.currentTarget) { if (suppressSectionClickRef.current) suppressSectionClickRef.current = false; else if (window.matchMedia('(pointer: coarse)').matches && canvasMode === 'select') toggleSectionSelection(section.id); else selectSection(section.id); } }}
            onKeyDown={(event) => sectionKeyDown(event, section)}>
            <div className="section-heading" style={{ transform: `scale(${1 / viewport.zoom})` }}
              onPointerDown={(event) => startSectionDrag(event, section)} onPointerMove={moveSectionPointer}
              onPointerUp={endSectionPointer} onPointerCancel={(event) => endSectionPointer(event, true)} onLostPointerCapture={(event) => endSectionPointer(event, true)}
              onClick={(event) => {
                const target = event.target instanceof Element ? event.target : null;
                if (target?.closest('button, a, input, textarea, select, summary')) return;
                activateSectionTitle(event, section);
              }}>
              <button type="button" className="section-move" style={{ display: 'none' }} title={`Move ${section.title} and its contents`} aria-label={`Move section ${section.title}`}
                onPointerDown={(event) => startSectionDrag(event, section)} onPointerMove={moveSectionPointer}
                onPointerUp={endSectionPointer} onPointerCancel={(event) => endSectionPointer(event, true)} onLostPointerCapture={(event) => endSectionPointer(event, true)}
                onKeyDown={(event) => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return; event.preventDefault();
                  nudgeSection(section.id, event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0,
                    event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0); }}>⠿</button>
              <div className="section-heading-copy">
                {renamingSectionId === section.id ? <>
                  <input autoFocus aria-label="Section title" value={section.title} onChange={(event) => updateSection(section.id, { title: event.target.value })}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); event.currentTarget.blur(); setRenamingSectionId(null); } }}
                    onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) setRenamingSectionId((current) => current === section.id ? null : current); }} />
                  <input aria-label="Section subtitle" placeholder="Add a subtitle" value={section.subtitle ?? ''} onChange={(event) => updateSection(section.id, { subtitle: event.target.value })}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); event.currentTarget.blur(); setRenamingSectionId(null); } }}
                    onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) setRenamingSectionId((current) => current === section.id ? null : current); }} />
                </> : <>
                  <strong className="section-title" onDoubleClick={() => { if (canvasActivationIntent('double-activate', activeSectionId === section.id) === 'edit') startSectionRename(section); }}>{section.title}</strong>
                  {section.subtitle && <small className="section-subtitle" onDoubleClick={() => { if (canvasActivationIntent('double-activate', activeSectionId === section.id) === 'edit') startSectionRename(section); }}>{section.subtitle}</small>}
                </>}
              </div>
            </div>
            {editingMode && !board.locked && activeSectionId === section.id && (section.width*viewport.zoom>=88 && section.height*viewport.zoom>=88 ? ['nw','ne','sw','se'] as const : ['se'] as const).map(corner=><button key={corner} type="button" className={`section-resize corner-grip corner-${corner}`} aria-label={`Resize section ${section.title} from ${corner}`}
              onPointerDown={(event) => startSectionResize(event, section,corner)} onPointerMove={moveSectionPointer}
              onPointerUp={endSectionPointer} onPointerCancel={(event) => endSectionPointer(event, true)} onLostPointerCapture={(event) => endSectionPointer(event, true)}
              onKeyDown={(event) => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return; event.preventDefault();
                resizeSectionTo(section,corner,event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0,event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0); }} />)}
          </div>)}
          {board.outfits.map((outfit) => {
            const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
            if (!bounds) return null;
            const headerFrame={x:bounds.left,y:bounds.top,width:bounds.width,height:bounds.height};
            const headerLane=boardHeaderLayout(outfit,headerFrame,layoutHeights[`header:${outfit.id}`]);
            const fittedHeader=headerLane?fitBoardHeader(headerFrame,headerLane):undefined;
            const containingSection = board.sections?.find((section) => section.boardIds.includes(outfit.id));
            const isTemplateBoard = Boolean(containingSection || outfit.presentation?.templateId && outfit.presentation.templateId !== 'default'
              || outfit.itemIds.some((itemId) => board.items.find((item) => item.id === itemId)?.placeholder));
            const effectiveStyle = resolveBoardStyle(outfit.presentation, outfit.styleOverrides);
            const sectionTint = containingSection ? sectionTintColors[containingSection.style] : null;
            const templateBoardSurface = sectionTint && !effectiveStyle.backgroundColor && !outfit.presentation?.backgroundImage
              ? `color-mix(in srgb, ${sectionTint} 12%, var(--color-surface-raised))` : undefined;
            const templateBoardBorder = sectionTint && !effectiveStyle.borderColor
              ? `color-mix(in srgb, ${sectionTint} 32%, var(--color-border))` : undefined;
            const itemsForBoard = outfitTotals.get(outfit.id) ?? [];
            const total = priceSummary(itemsForBoard, userSettings.preferredCurrency, exchangeRates);
            const spent = spentSummary(itemsForBoard, userSettings.preferredCurrency, exchangeRates);
            const budgetCurrency = outfit.budgetCurrency || userSettings.preferredCurrency;
            const budgetTotal = priceSummary(itemsForBoard, budgetCurrency, exchangeRates);
            const stillToBuy = priceSummary(itemsForBoard.filter((item) => !item.bought), userSettings.preferredCurrency, exchangeRates);
            const convertedBudget = outfit.budget;
            const isOverBudget = outfit.budget !== null
              && !budgetTotal.conversionMissing
              && convertedBudget !== null
              && Number.isFinite(convertedBudget)
              && budgetTotal.amount > convertedBudget;
            return (
              <div
                className={`outfit-frame board-background-${outfit.presentation?.backgroundPreset ?? 'paper'} board-pattern-${outfit.presentation?.patternPreset ?? 'none'} board-heading-${outfit.presentation?.headingPreset ?? 'sans'} board-template-${outfit.presentation?.templateId ?? 'default'} ${outfit.presentation?.visualTemplate ? 'visual-reference-template' : ''} ${outfit.presentation?.layeredTemplate ? 'layered-template-board' : ''} ${outfit.presentation?.hasAuthoredTitle ? 'has-authored-title' : ''} ${isTemplateBoard ? 'template-composition-board' : ''} ${containingSection ? `in-template-section section-parent-${containingSection.style}` : ''} ${outfit.locked ? 'is-locked' : ''} ${activeOutfitId === outfit.id ? 'is-active' : ''} ${validSelectedBoardIds.includes(outfit.id) ? 'is-board-selected' : ''}`}
                key={outfit.id}
                data-outfit-id={outfit.id}
                data-drop-state={(dropPreview?.targetId===outfit.id||externalDropTarget===outfit.id||(isAdding&&addDestinationId===outfit.id)||quickAdd?.boardId===outfit.id)?(outfit.locked?'locked':'target'):undefined}
                data-compact-resize={Math.min(bounds.width,bounds.height)*viewport.zoom<88}
                data-manual-frame={Boolean(outfit.clipContents)}
                role={outfit.presentation?.hasAuthoredTitle ? 'group' : undefined}
                aria-label={outfit.presentation?.hasAuthoredTitle ? `Board: ${outfit.name}` : undefined}
                tabIndex={outfit.presentation?.hasAuthoredTitle ? 0 : undefined}
                onKeyDown={(event) => {
                  if (shouldIgnoreCanvasKey(event) || !outfit.presentation?.hasAuthoredTitle || event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); selectBoard(outfit.id); }
                  if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();setContextInput('pointer');selectBoard(outfit.id);const r=event.currentTarget.getBoundingClientRect();setBoardMenu({id:outfit.id,x:r.left,y:r.top});}
                  if (event.shiftKey && event.key === 'F10') { event.preventDefault(); event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setBoardMenu({ id: outfit.id, x: rect.left + 20, y: rect.top + 20 }); }
                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); const d = event.shiftKey ? 16 : 8; nudgeBoard(outfit.id, event.key === 'ArrowLeft' ? -d : event.key === 'ArrowRight' ? d : 0, event.key === 'ArrowUp' ? -d : event.key === 'ArrowDown' ? d : 0); }
                }}
                onPointerDown={(event) => {
                  if (event.button === 2) { event.stopPropagation(); return; }
                  const target = event.target instanceof Element ? event.target : null;
                  if (target?.closest('.sticker, .board-element, button, a, input, select, textarea, [contenteditable="true"]')) return;
                  startOutfitDrag(event, outfit);
                }}
                onPointerMove={moveOutfit}
                onPointerUp={endOutfitDrag}
                onPointerCancel={cancelOutfitDrag}
                onLostPointerCapture={cancelOutfitDrag}
                onClick={(event) => { if (itemMovedRef.current) { itemMovedRef.current = false; return; } const target = event.target instanceof Element ? event.target : null; if (!target?.closest('.outfit-header, .sticker, .board-element, .outfit-label, button, a, input, select, textarea, [contenteditable="true"]')) { if (byFingerRef.current && editingMode && !multiSelectMode && isSecondTap(event.clientX, event.clientY)) openPasteAt(event.clientX, event.clientY); else selectBoard(outfit.id, event.metaKey || event.ctrlKey || event.shiftKey); } }}
                style={{ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height, borderColor: templateBoardBorder ?? effectiveStyle.borderColor ?? outfit.color ?? boardPalette[0], borderStyle: isTemplateBoard && !outfit.styleOverrides?.borderStyle && effectiveStyle.borderStyle !== 'none' ? 'solid' : effectiveStyle.borderStyle, borderWidth: effectiveStyle.borderStyle === 'none' || Math.min(bounds.width,bounds.height)<2 ? 0 : isTemplateBoard && !outfit.styleOverrides?.borderWidth ? 1 : effectiveStyle.borderWidth === 'regular' ? 2 : 1, borderRadius: isTemplateBoard && !outfit.styleOverrides?.corners ? 'var(--radius-medium)' : effectiveStyle.corners === 'square' ? 2 : effectiveStyle.corners === 'soft' ? 10 : 18, ...boardBackgroundStyle(outfit), backgroundColor: effectiveStyle.backgroundColor ?? templateBoardSurface ?? boardBackgroundStyle(outfit).backgroundColor }}
                >
                <div className="outfit-header" data-layout-key={`header:${outfit.id}`} style={fittedHeader?{top:fittedHeader.top,left:fittedHeader.left,right:"auto",width:fittedHeader.width,maxWidth:"none",maxHeight:"none",overflow:"visible",transform:`scale(${fittedHeader.scale})`,transformOrigin:"top left"}:{ transform: outfit.presentation?.layeredTemplate && !outfit.clipContents ? `scale(${1 / viewport.zoom})` : undefined, ...(outfit.clipContents?{maxHeight:Math.max(0,bounds.height-16),overflow:"hidden"}:{}) }} onPointerDown={(event) => startOutfitDrag(event, outfit)} onClick={(event) => {
                  if (itemMovedRef.current) { itemMovedRef.current = false; return; }
                  const target = event.target instanceof Element ? event.target : null;
                  if (target?.closest('input, select, textarea, .board-edit-action, .outfit-select-toggle, .set-budget-label')) return;
                  activateOutfitTitle(event, outfit);
                }}>
                {renamingOutfitId === outfit.id
                  ? <input ref={outfitTitleInputRef} className="outfit-label outfit-name-edit" aria-label="Board title" value={outfitNameDraft} onPointerDown={(event) => event.stopPropagation()} onClick={event=>event.stopPropagation()} onChange={(event) => updateTitleDraft(event.target.value)} onBlur={() => finishOutfitRename(outfit.id, true)} onKeyDown={(event) => {
                    event.stopPropagation();
                    if(event.nativeEvent.isComposing)return;
                    if (event.key === 'Enter') { event.preventDefault(); finishOutfitRename(outfit.id, true, true); }
                    else if (event.key === 'Escape') { event.preventDefault(); finishOutfitRename(outfit.id, false, true); }
                  }} />
                  : <button type="button"
                    className="outfit-label"
                    data-canvas-keyboard-object={`board:${outfit.id}`}
                    tabIndex={canvasObjectTabStop === `board:${outfit.id}` ? 0 : -1}
                    aria-describedby="canvas-keyboard-help"
                    onPointerDown={(event) => { if (event.pointerType !== 'touch') event.stopPropagation(); startOutfitDrag(event,outfit); }}
                    onClick={(event) => { event.preventDefault(); if (byFingerRef.current && editingMode && isSecondTap(event.clientX, event.clientY)) { event.stopPropagation(); startOutfitRename(outfit); } }}
                    onDoubleClick={(event) => { event.preventDefault(); event.stopPropagation(); if (!itemMovedRef.current) startOutfitRename(outfit); }}
                    title="Double-click to rename"
                    onKeyDown={(event) => {
                      if (shouldIgnoreCanvasKey(event)) return;
                      const selected = validSelectedBoardIds.includes(outfit.id);
                      if (event.key === 'F2') { event.preventDefault(); event.stopPropagation(); startOutfitRename(outfit); }
                      else if (event.key === 'Enter') {
                        event.preventDefault();
                        selectBoard(outfit.id);
                      } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                        setContextInput('pointer');
                        event.preventDefault();
                        const rect = event.currentTarget.getBoundingClientRect();
                        selectBoard(outfit.id); setBoardMenu({ id:outfit.id,x:rect.left,y:rect.bottom });
                      } else if (event.key === ' ') {
                        event.preventDefault();
                        selectBoard(outfit.id, true);
                      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
                        event.preventDefault();
                        event.stopPropagation(); requestDeleteSelectedBoardsAndContents();
                      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                        event.preventDefault();
                        if (selected) {
                          const step = event.shiftKey ? 16 : 8;
                          if(event.altKey){resizeBoardByKey(outfit,event.key,step);return;}
                          nudgeBoard(outfit.id, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
                            event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0);
                        } else focusAdjacentCanvasObject(event.currentTarget, event.key);
                      }
                    }}
                    aria-pressed={validSelectedBoardIds.includes(outfit.id)}
                  >
                    <strong className={`board-title-font-${effectiveStyle.titleFont} board-title-size-${effectiveStyle.titleSize} ${isTemplateBoard ? 'template-board-title' : ''}`} aria-label={outfit.name} style={{ color: effectiveStyle.titleColor, fontFamily: isTemplateBoard ? 'var(--font-ui)' : undefined, fontWeight: isTemplateBoard ? 600 : effectiveStyle.titleWeight === 'regular' ? 400 : effectiveStyle.titleWeight === 'medium' ? 500 : effectiveStyle.titleWeight === 'bold' ? 700 : 600, fontStyle: isTemplateBoard ? 'normal' : effectiveStyle.titleStyle, textAlign: effectiveStyle.titleAlign }}>{/^([0-9]{1,2}\s*\/\s*)(.*)$/.test(outfit.name) ? <><span className="board-title-number" aria-hidden="true">{outfit.name.match(/^([0-9]{1,2}\s*\/\s*)/)?.[1]}</span>{outfit.name.replace(/^[0-9]{1,2}\s*\/\s*/, '')}</> : outfit.name}</strong>
                  </button>}
                  {boardSelectionOpen && <button type="button" tabIndex={canvasObjectTabStop === `board:${outfit.id}` ? 0 : -1} className={`outfit-select-toggle ${validSelectedBoardIds.includes(outfit.id) ? 'is-selected' : ''}`}
                    onPointerDown={(event) => event.stopPropagation()} onClick={() => selectBoard(outfit.id, true)}
                    aria-label={`${validSelectedBoardIds.includes(outfit.id) ? 'Remove' : 'Add'} ${outfit.name} ${validSelectedBoardIds.includes(outfit.id) ? 'from' : 'to'} board selection`}
                    aria-pressed={validSelectedBoardIds.includes(outfit.id)}>{validSelectedBoardIds.includes(outfit.id) ? 'Selected' : 'Select'}</button>}
                  <div className={`outfit-price ${isOverBudget ? 'over-budget' : ''}`}>
                    <strong>{total.value === noPrice ? 'No prices yet' : <>{trackerAmount(total, userSettings.preferredCurrency)} <span>total</span></>}</strong>
                    {spent.convertedCount > 0 && <small>{trackerAmount(spent, userSettings.preferredCurrency)} spent{stillToBuy.convertedCount > 0 ? ` · ${stillToBuy.value} to go` : ''}</small>}
                    {total.conversionMissing && <small>Original currencies shown</small>}
                    {total.value !== noPrice && (spent.missing > 0 || total.missing > 0 && (outfit.budget === null || budgetTotal.conversionMissing)) && <small>{total.missing > 0 ? `${total.missing} total ${total.missing === 1 ? 'price' : 'prices'} missing` : ''}{total.missing > 0 && spent.missing > 0 ? ' · ' : ''}{spent.missing > 0 ? `${spent.missing} purchased ${spent.missing === 1 ? 'price' : 'prices'} missing` : ''}</small>}
                    {outfit.budget !== null && <small className={isOverBudget ? 'budget-over' : undefined}>Budget: {moneyWithCode(formatCurrency(outfit.budget, budgetCurrency, budgetCurrency), budgetCurrency)}{budgetGap(outfit.budget, budgetTotal, budgetCurrency, (amount) => formatCurrency(amount, budgetCurrency, budgetCurrency))}</small>}
                  </div>
                </div>
                {(dropPreview?.targetId===outfit.id||externalDropTarget===outfit.id) && <div className="board-drop-badge" role="status">{outfit.locked?'Board locked':'Drop into '+outfit.name}</div>}
                {!outfit.itemIds.length && (!outfit.clipContents||bounds.width>100&&bounds.height>100) && <p className="empty-board-copy">{touchScreen && editingMode ? 'Hold here to add a product.' : 'No products added yet.'}</p>}
                {editingMode && !board.locked && !outfit.locked && selectedBoardElement?.outfitId!==outfit.id && (activeOutfitId === outfit.id || validSelectedBoardIds.includes(outfit.id)) && resizeHandles(bounds.width*viewport.zoom,bounds.height*viewport.zoom,outfitResizeRef.current?.id===outfit.id?outfitResizeRef.current.corner:undefined).filter(corner => !touchScreen || (corner !== 'n' && corner !== 'nw')).map((corner) => <button key={corner}
                  className={`outfit-resize corner-grip corner-${corner}`} tabIndex={-1}
                  onPointerDown={(event) => startOutfitResize(event, outfit, bounds, corner)}
                  onPointerCancel={cancelOutfitDrag} onLostPointerCapture={cancelOutfitDrag}
                  title={`Drag to resize board from ${corner.toUpperCase()}`} aria-label={`Resize board ${outfit.name} from ${corner}`} />)}
              </div>
            );
          })}

          {board.outfits.flatMap((outfit) => {
            const bounds = getOutfitBounds(outfit, board.items, layoutHeights);
            if (!bounds) return [];
            return (outfit.elements ?? []).map((element) => {
              const selected = selectedBoardElement?.outfitId === outfit.id && selectedBoardElement.elementId === element.id;
              return <div
                key={element.id}
                className={`board-element board-element-${element.type} element-shape-${element.shape ?? 'none'} text-preset-${element.textPreset ?? 'clean'} text-size-${element.textSize ?? 'medium'} ${outfit.presentation?.visualTemplate ? 'visual-template-element' : ''} ${outfit.presentation?.layeredTemplate ? 'layered-template-element' : ''} ${element.textFrame ? `text-frame-${element.textFrame}` : ''} ${selected ? 'is-selected' : ''}`}
                data-canvas-keyboard-object={`element:${outfit.id}:${element.id}`}
                style={{ left: bounds.left + element.x, top: bounds.top + element.y, width: element.width, height: element.height, ...(outfit.clipContents?{clipPath:`inset(${Math.max(0,-element.y)}px ${Math.max(0,element.x+element.width-bounds.width)}px ${Math.max(0,element.y+element.height-bounds.height)}px ${Math.max(0,-element.x)}px)`}:{}), zIndex: selected ? 6 : Math.max(1, element.zIndex ?? 1), transform: `rotate(${element.rotation ?? 0}deg)`, backgroundColor: element.textFrameFill, '--text-frame-fill': element.textFrameFill, borderWidth: element.textFrame ? 1.3 * (element.textScale ?? 1) : undefined, color: element.color, fontFamily: element.fontFamily, fontSize: element.fontSize, fontWeight: element.fontWeight, fontStyle: element.fontStyle, letterSpacing: element.letterSpacing, lineHeight: element.lineHeight, '--element-color': element.color, '--ordinary-text-scale': element.textScale ?? 1 } as React.CSSProperties}
                onPointerDown={(event) => { if (inlineTextEdit?.elementId === element.id) { event.stopPropagation(); return; } startBoardElementDrag(event, outfit, element); }}
                onPointerMove={moveBoardElement}
                onPointerUp={endBoardElementMove}
                onPointerCancel={cancelBoardElementMove}
                onLostPointerCapture={cancelBoardElementMove}
                onClick={(event) => {
                  if (!byFingerRef.current || !editingMode || inlineTextEdit?.elementId === element.id) return;
                  if (isSecondTap(event.clientX, event.clientY)) { editTemplateText(outfit, element, event.currentTarget); return; }
                  setSelectedIds([]); setActiveOutfitId(outfit.id); setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id }); setBoardElementInspectorOpen(false);
                }}
                onDoubleClick={(event) => { event.stopPropagation(); if (editingMode) editTemplateText(outfit, element, event.currentTarget); }}
                onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); setQuickAdd(null); setActiveOutfitId(outfit.id); setSelectedBoardElement({ outfitId: outfit.id, elementId: element.id }); setSelectedIds([]); setBoardElementInspectorOpen(false); setTextMenu({ outfitId: outfit.id, elementId: element.id, x: event.clientX, y: event.clientY }); }}
                onKeyDown={(event) => {
                  if (shouldIgnoreCanvasKey(event) || event.target !== event.currentTarget) return;
                  if (event.key === ' ') { event.preventDefault(); setSelectedBoardElement(selected ? null : { outfitId: outfit.id, elementId: element.id }); return; }
                  if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); editTemplateText(outfit, element, event.currentTarget); return; }
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Backspace'].includes(event.key)) return;
                  event.preventDefault();
                  if (event.key === 'Delete' || event.key === 'Backspace') removeBoardElement(outfit.id, element.id);
                  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                    if (!selected) { focusAdjacentCanvasObject(event.currentTarget, event.key); return; }
                    const step = event.shiftKey ? 16 : 8;
                    updateBoardElement(outfit.id, element.id, { x: element.x + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0), y: element.y + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0) });
                  }
                }}
                tabIndex={canvasObjectTabStop === `element:${outfit.id}:${element.id}` ? 0 : -1}
                role="group"
                aria-describedby="canvas-keyboard-help"
                aria-label={element.type === 'text' ? `Board text: ${element.content}${element.locked?', locked':''}` : `${element.type} board decoration${element.locked?', locked':''}`}
              >
                {element.type === 'image' && element.imageUrl && <img src={element.imageUrl} alt="" />}
                {element.type === 'text' && <span style={{ textAlign: element.textAlign ?? 'left', ...(outfit.presentation?.layeredTemplate ? {
                  width: element.width / (element.textScale ?? 1), height: element.height / (element.textScale ?? 1), boxSizing: 'border-box', padding: element.textFrame ? `${(element.fontSize ?? 21) * .375}px ${(element.fontSize ?? 21) * .95}px` : 0,
                  transform: `scale(${element.textScale ?? 1})`, transformOrigin: 'center', display: 'flex', alignItems: 'center',
                  justifyContent: element.textAlign === 'center' ? 'center' : element.textAlign === 'right' ? 'flex-end' : 'flex-start',
                } : {}) }}>{inlineTextEdit?.elementId === element.id ? <textarea className="inline-template-editor" aria-label="Edit template text" autoFocus value={element.content ?? ''}
                  onFocus={(event) => event.currentTarget.select()} onChange={(event) => changeInlineText({ content: event.target.value.slice(0, 500) })}
                  onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); finishInlineText(true); } if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); finishInlineText(); } }}
                  style={{ textAlign: element.textAlign ?? 'left', padding: 0 }} /> : element.textCurve === 'arch' ? <svg className="curved-template-text" viewBox={`0 0 ${element.width / (element.textScale ?? 1)} ${element.height / (element.textScale ?? 1)}`} aria-hidden="true"><defs><path id={`curve-${element.id}`} d={`M0 ${element.height / (element.textScale ?? 1) * .8} Q${element.width / (element.textScale ?? 1) / 2} ${-element.height / (element.textScale ?? 1) * .45} ${element.width / (element.textScale ?? 1)} ${element.height / (element.textScale ?? 1) * .8}`} /></defs><text fill="currentColor" textAnchor="middle"><textPath href={`#curve-${element.id}`} startOffset="50%">{element.content}</textPath></text></svg> : element.content}</span>}
                {!['image', 'text'].includes(element.type) && <span aria-hidden="true" />}
                {editingMode && !board.locked && !outfit.locked && !element.locked && selected && inlineTextEdit?.elementId !== element.id && (element.width*viewport.zoom>=88 && element.height*viewport.zoom>=88 ? ['nw','ne','sw','se'] as const : ['se'] as const).map(corner=><button key={corner} className={`board-element-resize corner-grip corner-${corner}`} onPointerDown={(event) => startBoardElementResize(event, outfit, element,corner)} onPointerCancel={cancelBoardElementMove} onLostPointerCapture={cancelBoardElementMove} aria-label={`Resize selected board element from ${corner}`} />)}
              </div>;
            });
          })}

          {board.items.map((item) => {
            const containingOutfit = board.outfits.find((outfit) => outfit.itemIds.includes(item.id));
            const presentation = resolveItemPresentation(containingOutfit?.presentation, item.presentation);
            const availability = visibleAvailability(item);
            const layout = containingOutfit?.presentation?.layoutPreset ?? 'freeform';
            const sectionLabel = layout === 'routine-steps' ? `Step ${(containingOutfit?.itemIds.indexOf(item.id) ?? 0) + 1}`
              : layout === 'category-rows' || layout === 'capsule' ? productCategory(item.title) : '';
            const rect=itemRect(item);
            const parentBounds=containingOutfit?.clipContents?getOutfitBounds(containingOutfit,board.items,layoutHeights):null;
            const crop=parentBounds&&!dropPreview?.itemIds.includes(item.id)?{top:Math.max(0,parentBounds.top-rect.y),right:Math.max(0,rect.x+rect.width-parentBounds.left-parentBounds.width),bottom:Math.max(0,rect.y+rect.height-parentBounds.top-parentBounds.height),left:Math.max(0,parentBounds.left-rect.x)}:null;
            const clipped=Boolean(crop&&Object.values(crop).some(v=>v>0));
            const fullyCropped=Boolean(crop&&(crop.left+crop.right>=rect.width||crop.top+crop.bottom>=rect.height));
            const showsMetadata = Boolean(sectionLabel || presentation.showName || presentation.showPrice || presentation.showBrand || presentation.showAvailability
              || containingOutfit?.presentation?.templateId === 'reveal');
            return (
            <article
              className={`sticker ${item.cardSize?.height!==undefined?"fixed-card-size":""} ${clipped?"parent-cropped-card":""} ${containingOutfit ? '' : 'is-loose'} product-style-${presentation.preset} product-board-${containingOutfit?.presentation?.templateId ?? 'none'} image-shape-${presentation.shape} label-${presentation.labelPlacement} title-${presentation.titleSize} price-${presentation.priceSize} ${showsMetadata ? '' : 'metadata-hidden'} ${containingOutfit?.presentation?.visualTemplate ? 'visual-template-hotspot' : ''} ${containingOutfit?.presentation?.layeredTemplate ? 'layered-template-product' : ''} ${item.placeholder ? 'template-placeholder' : ''} ${selectedIds.includes(item.id) ? 'is-selected' : ''} ${item.bought ? 'is-bought' : ''} ${dropPreview?.itemIds.includes(item.id) ? 'is-dragging' : ''} ${dropPreview?.removing&&dropPreview.itemIds.includes(item.id) ? 'is-detaching' : ''}`}
              data-canvas-keyboard-object={`item:${item.id}`}
              aria-describedby="canvas-keyboard-help"
              key={item.id}
              data-item-id={item.id}
              data-compact-resize={Math.min(rect.width,rect.height)*viewport.zoom<88}
              data-layout-key={`item:${item.id}`}
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              style={{ left: item.x, top: item.y, width: itemCardWidth(item, containingOutfit) * itemScale(item), height:item.cardSize?.height!==undefined?rect.height:undefined, '--layout-item-scale':itemScale(item), '--product-label-unit': `${productLabelUnit(item.cardSize?.height!==undefined?rect.height:undefined)}px`, visibility:fullyCropped?"hidden":undefined, ...(containingOutfit?.presentation?.layeredTemplate ? { '--template-label-width': `${Math.max(item.cardSize?.width ?? item.templateCardSize?.width ?? 164, 164) * itemScale(item)}px`, '--template-label-size': `${11 * itemScale(item)}px`, '--template-label-gap': `${Math.max(3, (item.templateMarker && item.templateMarker.y >= itemArtworkHeight(item, containingOutfit) - 2 ? item.templateMarker.y + item.templateMarker.height - itemArtworkHeight(item, containingOutfit) + 3 : 3)) * itemScale(item)}px` } : {}) } as React.CSSProperties}
              onPointerDown={(event) => {
                lastItemPointerTypeRef.current = event.pointerType;
                if (event.button === 2) { event.stopPropagation(); return; }
                if (containingOutfit?.presentation?.visualTemplate && item.placeholder) startOutfitDrag(event, containingOutfit);
                else startItemDrag(event, item);
              }}
              onPointerMove={(event) => containingOutfit?.presentation?.visualTemplate && item.placeholder ? moveOutfit(event as unknown as React.PointerEvent<HTMLDivElement>) : moveItem(event)}
              onPointerUp={(event) => containingOutfit?.presentation?.visualTemplate && item.placeholder ? endOutfitDrag(event as unknown as React.PointerEvent<HTMLDivElement>) : endItemDrag(event)}
              onPointerCancel={(event) => containingOutfit?.presentation?.visualTemplate && item.placeholder ? cancelOutfitDrag(event as unknown as React.PointerEvent<HTMLDivElement>) : cancelItemDrag(event)}
              onLostPointerCapture={(event) => containingOutfit?.presentation?.visualTemplate && item.placeholder ? cancelOutfitDrag(event as unknown as React.PointerEvent<HTMLDivElement>) : cancelItemDrag(event)}
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea')) return;
                if (itemMovedRef.current) { itemMovedRef.current = false; return; }
                const url = productLink(item.sourceUrl);
                if (!editingMode) {
                  if (!url || item.placeholder) return;
                  // With a finger one tap is often just a scroll that did not happen, so opening a shop takes two.
                  if (!byFingerRef.current) { if (event.detail <= 1) openStore(url); return; }
                  if (isSecondTap(event.clientX, event.clientY)) openStore(url);
                  else if (tapHintsRef.current < 2) { tapHintsRef.current += 1; showCanvasNotice('Double tap to open it in the shop.', 1800); }
                  return;
                }
                if (multiSelectMode) {
                  if (lastItemPointerTypeRef.current === 'touch' && !(containingOutfit?.presentation?.visualTemplate && item.placeholder)) toggleProductSelection(item);
                  return;
                }
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                const now = Date.now(), previous = productTapRef.current;
                const doubleTap = previous?.id === item.id && now - previous.at < (byFingerRef.current ? 380 : 320);
                productTapRef.current = doubleTap ? null : { id: item.id, at: now };
                if (doubleTap && url && !item.placeholder) { setItemMenu(null); openStore(url); return; }
                if (item.placeholder) { openPlaceholder(item); return; }
                setSelectedIds((current) => current.includes(item.id) ? current : [item.id]); setItemMenu(null);
              }}
              title={!editingMode ? productLink(item.sourceUrl) ? 'Open product' : 'No product link added' : undefined}
              tabIndex={canvasObjectTabStop === `item:${item.id}` ? 0 : -1}
              onKeyDown={(event) => {
                if (shouldIgnoreCanvasKey(event) || event.target !== event.currentTarget) return;
                if (!editingMode) { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); const url = productLink(item.sourceUrl); if (shouldOpenProductLink(editingMode, 'enter', Boolean(url) && !item.placeholder)) openStore(url); } return; }
                if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                  event.preventDefault(); event.stopPropagation(); setContextInput('pointer');
                  const r=event.currentTarget.getBoundingClientRect(); showItemMenu(event.currentTarget,r.left+12,r.top+12); return;
                }
                const selected = selectedIds.includes(item.id);
                if (event.key === 'Enter') { event.preventDefault(); if (item.placeholder) openPlaceholder(item); else if(canvasActivationIntent('enter', selected)==='edit'&&!item.locked&&!board.locked&&!containingOutfit?.locked){setInspectorTab('details');setItemDetailsOpenId(item.id);} else { setSelectedIds([item.id]); setActiveOutfitId(null); } return; }
                if (event.key === ' ') { event.preventDefault(); if (item.placeholder) openPlaceholder(item); else setSelectedIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); return; }
                if ((event.key === 'Delete' || event.key === 'Backspace') && selected) { event.preventDefault(); event.stopPropagation(); requestDeletion(selectedIds); return; }
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                  event.preventDefault();
                  if (!selected) { focusAdjacentCanvasObject(event.currentTarget, event.key); return; }
                  if (item.locked || board.locked) return;
                  const step = event.shiftKey ? 16 : 8;
                  if(event.altKey){
                    const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight';
                    const delta={x:event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0,y:event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0};
                    updateItem(item.id,resizeProductEdge(itemRect(item),horizontal?'e':'s',delta,itemScale(item),itemArtworkHeight(item,containingOutfit)*itemScale(item),pageRect(),24)); return;
                  }
                  updateItem(item.id, { x: item.x + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0), y: item.y + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0) });
                }
              }}
              aria-label={item.placeholder ? `Replace ${item.placeholder.label}` : `${item.title}${item.locked ? ', locked' : ''}, ${itemPriceLabel(item, userSettings.preferredCurrency, userSettings.convertItemPrices, exchangeRates)}`}
            >
              <div className="sticker-content" style={clipped&&crop?{clipPath:`inset(${crop.top}px ${crop.right}px ${crop.bottom}px ${crop.left}px)`}:undefined}>
              {item.templateMarker && <span className="template-product-marker" style={{ left: item.templateMarker.x * itemScale(item), top: item.templateMarker.y * itemScale(item), width: item.templateMarker.width * itemScale(item), height: item.templateMarker.height * itemScale(item), fontSize: item.templateMarker.fontSize * itemScale(item) }}>{item.templateMarker.content}</span>}
              {item.placeholder ? <div className="placeholder-card" style={{ minHeight: itemArtworkHeight(item, containingOutfit) * itemScale(item) + 96 }}>
                <span className="placeholder-card-icon" aria-hidden="true">+</span>
                <strong>{item.placeholder.label}</strong>
              </div> : <>
              {dropPreview?.removing&&dropPreview.itemId===item.id && <span className="detach-feedback" role="status">Remove from board</span>}
              {presentation.showAvailability && availability && <span className={`stock-dot ${availability === 'Sold out' ? 'out-of-stock' : availability === 'Low stock' ? 'low-in-stock' : 'plenty-in-stock'}`} role="img" aria-label={`Availability: ${availability}`} />}
              <div className="sticker-art" style={{ height: itemArtworkHeight(item, containingOutfit) * itemScale(item) }}>
                <div className="product-image-shell">{item.isLoading && !item.imageUrl
                  ? <div className="product-image-skeleton" role="status" aria-label="Finding product image" />
                  : <img width={400} height={400} loading="lazy" decoding="async" style={{ objectFit: presentation.imageFit }} src={item.imageUrl ? displayedImage(item.imageUrl) : productPlaceholder(item.title)} onError={(event) => {
                    if (!item.imageUrl) return;
                    event.currentTarget.src = productPlaceholder(item.title);
                    if (item.isUserImage) return;
                    const brokenImages = { ...item.brokenImages, [item.imageUrl]: Date.now() };
                    const next = item.imageOptions?.find((url) => !brokenImages[url] || Date.now() - brokenImages[url] >= 15 * 60_000) || '';
                    updateItem(item.id, { imageUrl: next, brokenImages });
                    if (!next && !item.isUserImage) enrichmentAttempts.current.delete(item.id);
                  }} alt={item.imageUrl ? item.title : `Preview unavailable for ${item.title}`} />}</div>
                {item.imageIsGuess && <span className="best-guess-tag">Best guess image</span>}
                {item.unsure && <span className="unsure-tag">Unsure</span>}
                {item.bought && <span className="bought-tag">Bought</span>}

              </div>
              {showsMetadata && <div className="sticker-meta" style={{ textAlign: presentation.textAlign }}>
                {sectionLabel && <small className="product-section-label" style={{ color: presentation.textColor || undefined }}>{sectionLabel}</small>}
                {presentation.showName && <strong className="product-name" style={{ color: presentation.textColor || undefined }} title={cardProductTitle(item)}>{displayProductTitle(cardProductTitle(item))}</strong>}
                {showPrices && presentation.showPrice && <strong className="product-price" style={{ color: presentation.textColor || undefined }}>{itemPriceLabel(item, userSettings.preferredCurrency, userSettings.convertItemPrices, exchangeRates)}</strong>}
                {item.priceStale && <small className="resolution-status">Price may be out of date</small>}
                {item.isLoading && <small className="resolution-status" role="status">Finding product details…</small>}
                {editingMode && selectedIds.includes(item.id) && !item.isLoading && (!item.imageUrl || !hasValidProductPrice(item.price,item.currency)) && item.importStatus && item.importStatus !== 'complete' && <small className="resolution-status">{item.importStatus === 'blocked_site' ? 'This site can’t be added to Cura.' : item.importStatus === 'limit_reached' ? (accountRef.current?.boardKey === storageKey ? 'You’ve reached today’s limit for this store. Sign in for more, or add it yourself.' : 'You’ve reached this month’s limit for this store. You can add it yourself.') : item.importStatus === 'rate_limited' ? 'Too many imports right now. Try again soon.' : 'Couldn’t get everything from this store. Retry, or add it yourself.'}</small>}
                {presentation.showBrand && item.brand && <small className="product-brand" style={{ color: presentation.textColor || undefined }}>{item.brand}</small>}
                {presentation.showAvailability && (item.color || availability) && <small className="product-availability" style={{ color: presentation.textColor || undefined }}>{[item.color, availability].filter(Boolean).join(' · ')}</small>}
                {containingOutfit?.presentation?.templateId === 'reveal' && <div className="reveal-details">
                  {item.size && <small style={{ color: presentation.textColor || undefined }}>Size: {item.size}</small>}
                  {item.color && <small style={{ color: presentation.textColor || undefined }}>Colour: {item.color}</small>}
                  {availability && <small style={{ color: presentation.textColor || undefined }}>Stock: {availability}</small>}
                  {item.notes && <small className="reveal-notes" style={{ color: presentation.textColor || undefined }}>{item.notes}</small>}
                  {productLink(item.sourceUrl) && <a href={productLink(item.sourceUrl)} target="_blank" rel="noreferrer" onPointerDown={(event) => event.stopPropagation()}>Open product ↗</a>}
                </div>}
                {editingMode && !item.locked && !board.locked && !containingOutfit?.locked && selectedIds.includes(item.id) && productLink(item.sourceUrl) && !item.isLoading && item.importStatus !== 'blocked_site' && (!item.imageUrl || !hasValidProductPrice(item.price, item.currency)) && <button type="button" className="add-price-action retry-import-action" title="Retry importing product information" onPointerDown={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();void hydrateItemFromUrl(item.id,item.sourceUrl);}}>Retry import</button>}
                {editingMode && selectedIds.includes(item.id) && showPrices && presentation.showPrice && !hasValidProductPrice(item.price, item.currency) && !item.isLoading && <button className="add-price-action" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); openProductPriceEditor(item.id); }}>Add price</button>}
              </div>}
              </>}
              </div>
              {editingMode && !item.locked && !board.locked && !containingOutfit?.locked && selectedIds.includes(item.id) && resizeHandles(itemRect(item).width * viewport.zoom,itemRect(item).height * viewport.zoom,resizeRef.current?.id===item.id?resizeRef.current.corner:undefined).map((corner) => <button key={corner} className={`sticker-resize corner-grip corner-${corner}`} tabIndex={-1} onPointerDown={(event) => startItemResize(event, item, corner)} onPointerCancel={cancelItemDrag} onLostPointerCapture={cancelItemDrag}
                onKeyDown={(event) => {
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                  event.preventDefault(); event.stopPropagation();
                  updateItem(item.id, { scale: Math.min(2.5, Math.max(Number.EPSILON, itemScale(item) + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 0.05 : -0.05))) });
                }} title="Drag to resize product" aria-label={`Resize ${item.title} from ${corner}`} />)}
            </article>
          ); })}

          {alternativeItemId && board.items.map((item) => {
            if (item.id !== alternativeItemId) return null;
            const alternatives = alternativeSearches(item, userSettings.preferredCurrency);
            const otherColors = item.availabilityVerified && item.availability === 'Out of stock' && item.colorOptions.length > 1
              ? `${item.color || 'This colour'} is unavailable. Try ${item.colorOptions.filter((color) => color !== item.color).join(', ')}.`
              : '';
            const guidance = alternatives.category === 'fashion'
              ? 'Search for this piece secondhand first.'
              : alternatives.category === 'fragrance'
                ? 'Compare new fragrances by notes, concentration, and bottle size.'
                : alternatives.category === 'skincare' || alternatives.category === 'haircare'
                  ? `Explore new ${alternatives.category} products and compare ingredients before choosing.`
                  : alternatives.category === 'makeup'
                    ? 'Explore new makeup and check the shade before choosing.'
                    : alternatives.category === 'beauty'
                      ? 'Explore new products from beauty retailers.'
                      : 'Explore comparable new products.';
            return (
              <div className="alternatives-popover" key={`${item.id}-alternatives`} style={{ left: item.x + cardWidth + 12, top: item.y + 35 }} onPointerDown={(event) => event.stopPropagation()}>
                <div><span>{alternatives.category.toUpperCase()} ALTERNATIVES</span><button onClick={() => setAlternativeItemId(null)}>×</button></div>
                <p>{otherColors} {guidance}</p>
                {alternatives.links.map((option) => <a href={option.url} target="_blank" rel="noreferrer" key={option.name}>{option.name}<b>Search ↗</b></a>)}
              </div>
            );
          })}

        </div>

        {selectionBox && <div className="selection-box" style={{ left: Math.min(selectionBox.start.x, selectionBox.current.x), top: Math.min(selectionBox.start.y, selectionBox.current.y), width: Math.abs(selectionBox.current.x - selectionBox.start.x), height: Math.abs(selectionBox.current.y - selectionBox.start.y) }} />}

        {false && <div className="legacy-zoom-controls" aria-label="Canvas navigation controls">
          <button onClick={() => zoomBy(0.1)} aria-label="Zoom in">+</button>
          <button onClick={() => zoomBy(-0.1)} aria-label="Zoom out">−</button>
          <button className="fit-canvas" onClick={fitCanvas} aria-label="Fit canvas">Fit</button>
          <button className={`pan-canvas ${navigationMode ? 'is-active' : ''}`} onClick={() => setNavigationMode(!navigationMode)} aria-pressed={navigationMode} aria-label={navigationMode ? 'Finish moving canvas' : 'Grab canvas'}>{navigationMode ? 'Done' : 'Pan'}</button>
        </div>}
        {boardSelectionOpen && board.outfits.length > 0 && <div className="board-bulk-actions" role="group" aria-label="Board selection" onPointerDown={(event) => event.stopPropagation()}>
          <div className="board-bulk-heading"><strong>{validSelectedBoardIds.length} {validSelectedBoardIds.length === 1 ? 'board' : 'boards'} selected</strong><button type="button" onClick={() => { setBoardSelectionOpen(false); setSelectedBoardIds([]); setActiveOutfitId(null); }} aria-label="Finish selecting boards">Done</button></div>
          <div className="board-bulk-choices" aria-label="Choose boards">
            {board.outfits.map((outfit) => <button type="button" key={outfit.id} aria-pressed={validSelectedBoardIds.includes(outfit.id)}
              className={validSelectedBoardIds.includes(outfit.id) ? 'is-selected' : ''} onClick={() => selectBoard(outfit.id, true, true)}>{outfit.name}</button>)}
          </div>
          <div className="board-bulk-footer"><button type="button" onClick={selectAllBoards} disabled={validSelectedBoardIds.length === board.outfits.length}>Select all boards</button>
            {boardDeleteLabel && <button type="button" className="board-bulk-delete" onClick={deleteSelectedBoardContainers}>Dissolve boards, keep items</button>}
            {boardDeleteLabel && <button type="button" className="board-bulk-delete" onClick={requestDeleteSelectedBoardsAndContents}>{validSelectedBoardIds.length === board.outfits.length ? 'Delete all boards and contents' : 'Delete selected boards and contents'}</button>}</div>
          {boardDeleteLabel && <small>Deleting boards alone keeps their items. Deleting boards and contents removes their items from this canvas.</small>}
        </div>}
        {touchScreen ? !firstLook && <div className={`zoom-controls canvas-toolbar touch-bar ${editingMode ? 'is-editing' : ''}`} role="group" aria-label="Canvas controls" onPointerDown={(event) => event.stopPropagation()}>
          {editingMode ? <>
            <button type="button" className="canvas-add" onClick={openAddLink}>+ Add</button>
            {multiSelectMode ? <button type="button" className="is-active" onClick={() => setMultiSelectMode(false)}>{selectedIds.length} picked</button>
              : selectedIds.length === 1 || validSelectedBoardIds.length === 1 ? <button type="button" className="canvas-item-options" onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                if (selectedIds.length === 1) { const sticker = boardRef.current?.querySelector<HTMLElement>(`.sticker[data-item-id="${CSS.escape(selectedIds[0])}"]`); if (sticker) showItemMenu(sticker, rect.left, rect.top); }
                else { setItemMenu(null); setQuickAdd(null); setBoardMenu({ id: validSelectedBoardIds[0], x: rect.left, y: rect.top }); }
              }}>Options</button>
              : <button type="button" onClick={() => createNewBoard()}>New board</button>}
            <button type="button" className="icon" onClick={() => { travel('undo'); clearCanvasSelection(); }} disabled={!history.past.length} aria-label="Undo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3" /></svg></button>
          </> : <>
            <button type="button" onClick={fitCanvas} aria-label="Fit canvas">Fit</button>
            {devView === 'creator' && <button type="button" onClick={() => { void publishCollection(); }}>Share</button>}
          </>}
          <details className="canvas-more"><summary aria-label="More"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg></summary><div className="canvas-more-menu" onClick={e=>{if(e.target instanceof Element&&e.target.closest('button'))e.currentTarget.parentElement?.removeAttribute('open');}}>
            {editingMode && <><button type="button" onClick={() => setMultiSelectMode(!multiSelectMode)} aria-pressed={multiSelectMode}>{multiSelectMode ? 'Done picking' : 'Pick several'}</button>
              {multiSelectMode && <button type="button" onClick={() => setSelectedIds(board.items.map((item) => item.id))}>Pick everything</button>}
              <button type="button" onClick={() => { travel('redo'); clearCanvasSelection(); }} disabled={!history.future.length}>Redo</button>
              {(selectedIds.length > 0 || selectedBoardIds.length > 0) && <button type="button" onClick={() => createNewBoard()}>New board</button>}
              {board.locked && <button type="button" onClick={() => setBoard((current) => ({ ...current, locked: false }))}>Unlock canvas</button>}</>}
            {findable.length > 0 && <button type="button" onClick={() => setIsFinding(true)}>Find a product</button>}
            {editingMode && <button type="button" onClick={fitCanvas}>Show everything</button>}
            {(selectedIds.length > 0 || selectedBoardIds.length > 0) && <button type="button" onClick={zoomToSelection}>Zoom to it</button>}
            <button type="button" onClick={() => zoomBy(1)}>Zoom in</button>
            <button type="button" onClick={() => zoomBy(-1)}>Zoom out</button>
          </div></details>
          {editingMode ? <button type="button" className="finish" onClick={stopEditing}>Done</button>
            : <button type="button" className="edit" onClick={startEditing}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19l-4 1Z" /></svg>Edit</button>}
        </div> : <div className="zoom-controls canvas-toolbar" aria-label="Canvas controls" onPointerDown={(event) => event.stopPropagation()}>
          {editingMode && <><button type="button" className="canvas-add" onClick={openAddLink} title="Add item or paste a product link"><span className="toolbar-full-label">+ Add item</span><span className="toolbar-compact-label">+ Add</span></button>
          {selectedIds.length === 1 && <button type="button" className="canvas-item-options" onClick={(event) => { const sticker = boardRef.current?.querySelector<HTMLElement>(`.sticker[data-item-id="${CSS.escape(selectedIds[0])}"]`); if (!sticker) return; const rect = event.currentTarget.getBoundingClientRect(); showItemMenu(sticker, rect.left, rect.top); }}>Options</button>}
          <button type="button" className={`canvas-select-mode ${canvasMode === 'select' ? 'is-active' : ''}`} onClick={() => setCanvasMode('select')} aria-pressed={canvasMode === 'select'}>Select</button>
          </>}
          <button type="button" className={`pan-canvas ${navigationMode ? 'is-active' : ''}`} onClick={() => setNavigationMode(!navigationMode)} aria-pressed={navigationMode} aria-label={navigationMode ? 'Stop moving canvas' : 'Move canvas'}><span className="toolbar-full-label">{navigationMode ? 'Hand' : 'Hand / Pan'}</span><span className="toolbar-compact-label">Pan</span></button>
          <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out">−</button>
          <button type="button" className="zoom-level-button" onClick={() => setZoomLevel(1)} aria-label={`Reset zoom from ${Math.round(viewport.zoom * 100)} percent to 100 percent`}>{Math.round(viewport.zoom * 100)}%</button>
          <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in">+</button>
          <button type="button" onClick={fitCanvas} aria-label="Fit canvas">Fit</button>
          <details className="canvas-more"><summary>More</summary><div className="canvas-more-menu" onClick={e=>{if(e.target instanceof Element&&e.target.closest('button'))e.currentTarget.parentElement?.removeAttribute('open');}}>
          <button className="compact-zoom-reset" type="button" onClick={()=>setZoomLevel(1)}>Reset zoom ({Math.round(viewport.zoom*100)}%)</button>
          {editingMode && <><button type="button" className={multiSelectMode ? 'is-active' : ''} onClick={() => { setCanvasMode('select'); setMultiSelectMode(!multiSelectMode); }} aria-pressed={multiSelectMode}>{multiSelectMode ? 'Done selecting' : 'Select multiple'}</button>{multiSelectMode && <button type="button" onClick={()=>setSelectedIds(board.items.map((item) => item.id))}>Select all</button>}</>}
          {TEMPLATES_ON && editingMode && !board.locked && <button type="button" onClick={() => setTemplatePickerOpen(true)}>Start from a template</button>}
          {findable.length > 0 && <button type="button" onClick={() => setIsFinding(true)}>Find a product</button>}
          <button type="button" onClick={fitCanvas} aria-label="View all boards">Overview</button>
          {(selectedIds.length>0||selectedBoardIds.length>0) && <button type="button" onClick={zoomToSelection} aria-label="Zoom to selection">Zoom to selection</button>}
          {editingMode && <><button type="button" onClick={()=>{travel('undo');clearCanvasSelection();}} disabled={!history.past.length}>Undo</button><button type="button" onClick={()=>{travel('redo');clearCanvasSelection();}} disabled={!history.future.length}>Redo</button></>}
          {editingMode && <button type="button" className="board-lock-toggle" aria-pressed={Boolean(board.locked)} onClick={() => setBoard((current) => ({ ...current, locked: !current.locked }))}>{board.locked ? 'Unlock board' : 'Lock board'}</button>}
          </div></details>
        </div>}
        <span id="canvas-keyboard-help" className="sr-only">Click to select a product. Right-click or touch and hold for actions. Use Enter to select or edit. Space toggles selection. Arrow keys move between unselected objects and nudge a selected object; Shift and an arrow nudges farther. Alt and an arrow resizes a selected product or board. Shift+F10 opens the selected product or board context menu. Delete or Backspace removes the selected object. Escape clears selection.</span>
        <span className="sr-only" role="status" aria-live="polite">{canvasSelectionAnnouncement(canvasSelection)}</span><span className={saveStatus.startsWith('Could')?'save-error':'sr-only'} role="status">{saveStatus}</span>
        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{canvasActionAnnouncement}</span>
      </section>
      {activeSection && !inspectorOpen && !itemMenu && !boardMenu && <div className="section-toolbar" aria-label={`${activeSection.title} section actions`}>
        <button type="button" onClick={() => startSectionRename(activeSection)}>Rename</button>
        <button type="button" onClick={() => showSectionStyle(activeSection)}>Style</button>
        {sectionStyleOpenId === activeSection.id && !compactSectionViewport() && <select aria-label="Section style" autoFocus value={activeSection.style} onChange={(event) => { updateSection(activeSection.id, { style: event.target.value as SectionStyle }); setSectionStyleOpenId(null); }} onKeyDown={(event) => { if (event.key === 'Escape') setSectionStyleOpenId(null); }} onBlur={() => setSectionStyleOpenId(null)}>
          <option value="paper">Paper</option><option value="sage">Sage</option><option value="blush">Blush</option><option value="cream">Cream</option><option value="outline">Outline</option>
        </select>}
        <details className="section-more"><summary>Actions</summary><div>
          <button type="button" onClick={() => { if (board.locked) return; setBoard((current) => removeSection(current, activeSection.id)); setActiveSectionId(null); setSectionMobileEditorId(null); }}>Remove frame</button>
          <button type="button" className="menu-danger" onClick={() => { if (!editingMode) return; if (!userSettings.skipBoardDeleteConfirmation && !window.confirm(`Delete ${activeSection.title} and its boards and products?`)) return; setBoard((current) => removeSection(current, activeSection.id, true)); setActiveSectionId(null); setSectionMobileEditorId(null); }}>Delete group</button>
        </div></details>
      </div>}
      {activeBoardElement && selectedBoardElement && !boardElementInspectorOpen && !itemMenu && !boardMenu && !textMenu && !inlineTextEdit && <div className="element-toolbar" aria-label="Board element actions">
        <button type="button" onClick={()=>{setInspectorTab('details');setBoardElementInspectorOpen(true);}}>Edit</button>
        {activeOutfit&&<button type="button" disabled={board.locked||activeOutfit.locked} onClick={()=>updateBoardElement(activeOutfit.id,activeBoardElement.id,{locked:!activeBoardElement.locked})}>{activeBoardElement.locked?'Unlock':'Lock'}</button>}
        <details className="board-toolbar-more"><summary>Actions</summary><div>
          {activeOutfit&&<button type="button" onClick={()=>duplicateBoardElement(activeOutfit,activeBoardElement)}>Duplicate</button>}
          <button type="button" className="menu-danger" onClick={()=>removeBoardElement(selectedBoardElement.outfitId,selectedBoardElement.elementId)}>Delete</button>
        </div></details>
      </div>}
      {textMenu && activeBoardElement && activeOutfit && <div className="item-menu text-context-menu" role="group" aria-label="Text actions" style={floatingPosition(textMenu.x, textMenu.y, 190, 230)}>{contextSheetGrip()}
        <button onClick={() => { const target = document.querySelector<HTMLElement>(`[data-canvas-keyboard-object="element:${activeOutfit.id}:${activeBoardElement.id}"]`); if (target) editTemplateText(activeOutfit, activeBoardElement, target); setTextMenu(null); }}>Edit</button>
        <button onClick={() => { updateBoardElement(activeOutfit.id, activeBoardElement.id, { locked: !activeBoardElement.locked }); setTextMenu(null); }}>{activeBoardElement.locked ? 'Unlock' : 'Lock'}</button>
        {activeBoardElement.type==='text'&&<button onClick={async()=>{try{await navigator.clipboard.writeText(activeBoardElement.content??'');announceCanvasAction('Text copied.');setTextMenu(null);}catch{announceCanvasAction('Clipboard unavailable. Open Edit to select and copy the text.');}}}>Copy text</button>}
        <button onClick={() => { duplicateBoardElement(activeOutfit, activeBoardElement); setTextMenu(null); }}>Duplicate</button>
        <button className="menu-danger" onClick={() => { removeBoardElement(activeOutfit.id, activeBoardElement.id); setTextMenu(null); }}>Delete</button>
      </div>}
      {inlineTextEdit && activeBoardElement && <div className="inline-text-tools" role="toolbar" aria-label="Text formatting" style={floatingPosition(inlineTextEdit.x, inlineTextEdit.y, 280, 40)} onKeyDown={(event) => { if (event.key === 'Escape') finishInlineText(true); }}>
        <select aria-label="Text font" value={activeBoardElement.fontFamily ?? 'Arial, sans-serif'} onChange={(event) => changeInlineText({ fontFamily: event.target.value })}>
          <option value={activeBoardElement.fontFamily ?? 'Arial, sans-serif'}>Font</option><option value="Arial, sans-serif">Sans serif</option><option value={'CuraPinkSerif, "Times New Roman", serif'}>Serif</option>
        </select>
        <input aria-label="Text size" type="number" min="6" max="160" value={Math.round((activeBoardElement.fontSize ?? 21) * 10) / 10} onChange={(event) => changeInlineText({ fontSize: Math.max(6, Math.min(160, Number(event.target.value) || 21)) })} />
        <input aria-label="Text colour" type="color" value={activeBoardElement.color ?? '#1b1b19'} onChange={(event) => changeInlineText({ color: event.target.value })} />
        <select aria-label="Text alignment" value={activeBoardElement.textAlign ?? 'left'} onChange={(event) => changeInlineText({ textAlign: event.target.value as BoardElement['textAlign'] })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select>
        <button type="button" aria-label="Finish editing" title="Done" onClick={() => finishInlineText()}>✓</button>
      </div>}
      {activeSection && sectionMobileEditorId === activeSection.id && <aside className="section-mobile-editor" aria-label={`Edit section ${activeSection.title}`}>
        <div><strong>Section</strong><button type="button" onClick={() => setSectionMobileEditorId(null)} aria-label="Close section editor">×</button></div>
        <label>Title<input aria-label="Section title" value={activeSection.title} onChange={(event) => updateSection(activeSection.id, { title: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') setSectionMobileEditorId(null); if (event.key === 'Escape') { setSectionMobileEditorId(null); setActiveSectionId(null); } }} /></label>
        <label>Subtitle<input aria-label="Section subtitle" value={activeSection.subtitle ?? ''} placeholder="Optional" onChange={(event) => updateSection(activeSection.id, { subtitle: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') setSectionMobileEditorId(null); if (event.key === 'Escape') { setSectionMobileEditorId(null); setActiveSectionId(null); } }} /></label>
        <label>Style<select value={activeSection.style} onChange={(event) => updateSection(activeSection.id, { style: event.target.value as SectionStyle })}>
          <option value="paper">Paper</option><option value="sage">Sage</option><option value="blush">Blush</option><option value="cream">Cream</option><option value="outline">Outline</option>
        </select></label>
        <div className="section-mobile-actions">
          <button type="button" onClick={() => { if (board.locked) return; setBoard((current) => removeSection(current, activeSection.id)); setActiveSectionId(null); setSectionMobileEditorId(null); }}>Remove frame</button>
          <button type="button" onClick={() => { if (!editingMode) return; if (!userSettings.skipBoardDeleteConfirmation && !window.confirm(`Delete ${activeSection.title} and its boards and products?`)) return; setBoard((current) => removeSection(current, activeSection.id, true)); setActiveSectionId(null); setSectionMobileEditorId(null); }}>Delete group</button>
        </div>
      </aside>}

      {isClosetOpen && (
        <aside className="closet-drawer">
          <div className="closet-header">
            <div>
              <h2>🛍 My Purchases</h2>
              <p>{boughtItems.length} purchased product{boughtItems.length === 1 ? '' : 's'} · {closetTotal.estimated ? 'Estimated spent' : 'Spent'}: <strong>{closetTotal.value}</strong>{closetTotal.missing > 0 && ` · ${closetTotal.missing} price missing`}</p>
            </div>
            <button onClick={() => setIsClosetOpen(false)}>×</button>
          </div>

          <div className="closet-tabs">
            {closetCategories.map((cat) => (
              <button key={cat} className={closetCategory === cat ? 'is-active' : ''} onClick={() => setClosetCategory(cat)}>
                {cat}
              </button>
            ))}
          </div>

          <div className="closet-grid">
            {closetFilteredItems.map((item) => (
              <div className="closet-card" key={item.id} onClick={() => { setSelectedIds([item.id]); setItemDetailsOpenId(item.id); }}>
                {item.imageUrl ? <img src={displayedImage(item.imageUrl)} alt="" /> : <div className="closet-placeholder">⌁</div>}
                <div className="closet-card-info">
                  <strong>{item.title}</strong>
                  <span>{item.brand}</span>
                  <small>{itemPriceLabel(item, userSettings.preferredCurrency, userSettings.convertItemPrices, exchangeRates)}</small>
                </div>
                <button
                  className="unbought-btn"
                  title="Move back to wishlist"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleBought(item);
                  }}
                >
                  Move to board
                </button>
              </div>
            ))}
            {!closetFilteredItems.length && (
              <div className="closet-empty">
                <p>No acquired products in this category yet. Right-click or touch and hold a card to mark it as bought.</p>
              </div>
            )}
          </div>
        </aside>
      )}

      {isSettingsOpen && (
        <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setIsSettingsOpen(false); }}>
          <div className="add-modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onMouseDown={(event) => event.stopPropagation()}>
          <form onSubmit={(event) => { event.preventDefault(); setIsSettingsOpen(false); }}>
            <div className="modal-heading">
              <div>
                <span className="eyebrow">PREFERENCES</span>
                <h2 id="settings-title">Settings</h2>
              </div>
              <button type="button" onClick={() => setIsSettingsOpen(false)}>×</button>
            </div>

            <div className="two-col">
              <label>Preferred Currency
                <select value={userSettings.preferredCurrency} onChange={(e) => setUserSettings((s) => ({ ...s, preferredCurrency: e.target.value }))}>
                  {currencyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>Measurement System
                <select value={userSettings.measurementSystem} onChange={(e) => setUserSettings((s) => ({ ...s, measurementSystem: e.target.value }))}>
                  <option value="imperial">Imperial (in, lb)</option>
                  <option value="metric">Metric (cm, kg)</option>
                </select>
              </label>
            </div>

            <label className="switch-row"><input type="checkbox" checked={userSettings.convertItemPrices} onChange={(event) => setUserSettings((settings) => ({ ...settings, convertItemPrices: event.target.checked }))} /> Display item prices in my preferred currency</label>
            <p className="modal-note">Converted prices are estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a></p>
            <p className="modal-note">Imported prices use a saved exchange-rate estimate. Original listing prices and currencies are preserved. If a rate is unavailable, the original currency is shown separately.</p>

            <label>Location
              <input autoComplete="address-level2" value={userSettings.location} onChange={(e) => setUserSettings((s) => ({ ...s, location: e.target.value }))} placeholder="e.g. New York, US" />
            </label>

            <button className="sizing-settings-button" type="button" onClick={() => { setIsSettingsOpen(false); setIsSizingOpen(true); }}>Sizing preferences</button>
            <p className="modal-note">Set category-specific clothing and shoe sizes for more relevant availability.</p>

            <label className="switch-row"><input type="checkbox" checked={Boolean(board.locked)} onChange={event=>setBoard(c=>({...c,locked:event.target.checked}))} /> Lock entire canvas</label>
            <label className="switch-row"><input type="checkbox" checked={!userSettings.skipBulkDeleteConfirmation} onChange={(event) => setUserSettings((settings) => ({ ...settings, skipBulkDeleteConfirmation: !event.target.checked }))} /> Confirm before deleting multiple items</label>
            <label className="switch-row"><input type="checkbox" checked={!userSettings.skipBoardDeleteConfirmation} onChange={(event) => setUserSettings((settings) => ({ ...settings, skipBoardDeleteConfirmation: !event.target.checked }))} /> Confirm before removing a board and its items</label>
            <label className="switch-row"><input type="checkbox" checked={!userSettings.skipExternalLinkConfirmation} onChange={(event) => setUserSettings((settings) => ({ ...settings, skipExternalLinkConfirmation: !event.target.checked }))} /> Confirm before opening external product websites</label>

            <p className="modal-note"><a href="/privacy.html" target="_blank" rel="noreferrer">Privacy: what Cura stores</a> · <a href="/terms.html" target="_blank" rel="noreferrer">Terms of use</a> · <a href="/help.html" target="_blank" rel="noreferrer">Help</a></p>
            <label className="switch-row"><input type="checkbox" checked={!leftOut} onChange={(event) => { setLeftOut(!event.target.checked); setLeftOutOfTotals(!event.target.checked); }} /> Count me in Cura’s group totals (never who you are)</label>
            <button className="clear-board-button is-plain" type="button" onClick={openFeedback}>Send feedback</button>
            <button className="clear-board-button is-plain" type="button" onClick={() => downloadBoardsCopy(boardKey)}>Download a copy of my boards</button>
            <button className="submit-button" type="submit">Save settings</button>
            <button className="clear-board-button" type="button" onClick={confirmClearBoard ? clearEntireBoard : () => setConfirmClearBoard(true)}>
              {confirmClearBoard ? 'Confirm: delete all items and boards' : 'Clear all items and boards'}
            </button>
          </form>
          </div>
        </div>
      )}

      {isSizingOpen && <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) closeSizingEditor(); }}>
        <div className="add-modal sizing-modal" role="dialog" aria-modal="true" aria-labelledby="sizing-title" onMouseDown={(event) => event.stopPropagation()}>
        <form onSubmit={(event) => { event.preventDefault(); closeSizingEditor(); }}>
          <div className="modal-heading"><div><span className="eyebrow">SIZE PROFILE</span><h2 id="sizing-title">Sizing preferences</h2></div><button type="button" autoFocus aria-label="Close sizing preferences" onClick={closeSizingEditor}>×</button></div>
          <p className="modal-note">Cura uses these only when a retailer provides a confident size-level inventory match. Otherwise, availability stays hidden.</p>
          <div className="size-preference-list">
            {sizingPreferenceRow('generalClothing', 'General clothing', 'clothing', true)}
            {sizingPreferenceRow('tops', 'Tops and activewear', 'clothing')}
            {sizingPreferenceRow('bottoms', 'Bottoms, skirts and trousers', 'bottoms')}
            {sizingPreferenceRow('dresses', 'Dresses and jumpsuits', 'clothing')}
            {sizingPreferenceRow('shoes', 'Shoes', 'shoes')}
          </div>
          <button className="submit-button" type="submit">Save sizing preferences</button>
        </form>
        </div>
      </div>}

      {inspectorOpen && <aside className={`inspector ${selectedItem ? 'selected-product-inspector' : ''} ${compactTemplateProduct ? 'compact-template-inspector' : ''}`} aria-label={activeBoardElement ? 'Board element inspector' : activeOutfit && !selectedItem ? 'Board inspector' : 'Product inspector'}>
        <div className="inspector-heading"><span>{activeBoardElement ? 'Element details' : activeOutfit && !selectedItem ? 'Board details' : 'Product details'}</span><button type="button" onClick={closeInspectorSurface} aria-label="Close inspector">×</button></div>
        <div className={`inspector-tabs ${compactTemplateProduct ? 'compact-hidden-tabs' : ''}`} role="tablist" aria-label="Inspector sections">
          <button id="inspector-tab-details" type="button" role="tab" aria-controls="inspector-panel-details" aria-selected={inspectorTab==='details'} tabIndex={inspectorTab==='details'?0:-1} className={inspectorTab==='details'?'is-active':''} onClick={()=>setInspectorTab('details')} onKeyDown={(event) => handleInspectorTabKeyDown(event, 'details')}>Details</button>
          <button id="inspector-tab-look" type="button" role="tab" aria-controls="inspector-panel-look" aria-selected={inspectorTab==='look'} tabIndex={inspectorTab==='look'?0:-1} className={inspectorTab==='look'?'is-active':''} onClick={()=>setInspectorTab('look')} onKeyDown={(event) => handleInspectorTabKeyDown(event, 'look')}>Look</button>
        </div>
        {selectedItem && compactTemplateProduct && itemDetailsOpenId === selectedItem.id && inspectorTab === 'details' && <section className="compact-product-fields" aria-label="Template product details">
            <button type="button" className="compact-lock-action" onClick={() => updateItem(selectedItem.id, { locked: !selectedItem.locked })} aria-pressed={Boolean(selectedItem.locked)}>{selectedItem.locked ? 'Unlock position' : 'Lock position'}</button>
            <PictureSearch key={selectedItem.id} productName={[selectedItem.brand, selectedItem.title].filter(Boolean).join(' ')} onPick={(imageUrl) => updateItem(selectedItem.id, { imageUrl, isUserImage: true })} />
            <label>Name<input value={selectedItem.title} onChange={(event) => updateItem(selectedItem.id, { title: event.target.value, titleManual: true, fieldSources: { ...selectedItem.fieldSources, title: 'user_edit' } })} /></label>
            <div className="two-col">
              <label>Price
                <input type="number" min="0" step="any" inputMode="decimal" value={selectedItem.price ?? ''} onChange={(event) => {
                  const value = event.target.value;
                  const price = value === '' ? null : Number(value);
                  if (price !== null && (!Number.isFinite(price) || price < 0)) return;
                  const updatedAt = new Date().toISOString();
                  updateItem(selectedItem.id, { price, priceManual: price !== null, priceStale: false, currencyAssumed: false, priceEstimated: false, estimateLow: undefined, estimateHigh: undefined, priceReference: price === null ? undefined : 'Manually entered price', priceInfo: price === null ? undefined : { ...(selectedItem.priceInfo ?? {}), amount: price, currency: selectedItem.currency, source: 'user', updatedAt, verifiedAt: updatedAt, currencyAssumed: false, variantVerified: true }, resolutionStatus: price !== null && selectedItem.title && selectedItem.currency ? 'RESOLVED' : selectedItem.title || selectedItem.imageUrl ? 'PARTIAL' : 'UNRESOLVED', fieldSources: { ...selectedItem.fieldSources, ...(price === null ? {} : { price: 'user_edit', currency: 'user_edit' }) } });
                }} placeholder="Enter product price" />
              </label>
              <label>Currency
                <select value={selectedItem.currency} onChange={(event) => updateItem(selectedItem.id, { currency: event.target.value, currencyAssumed: false, priceManual: selectedItem.price !== null, fieldSources: { ...selectedItem.fieldSources, currency: 'user_edit' } })}>
                  <option value="">Choose currency</option>{currencyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <details className="compact-product-replace"><summary>Replace product</summary>
            <label>New product link<input type="url" placeholder="https://…" value={selectedItem.sourceUrl} onChange={(event) => updateItem(selectedItem.id, { sourceUrl: event.target.value })} /></label>
            <button type="button" onClick={() => { if (normaliseProductUrl(selectedItem.sourceUrl)) void hydrateItemFromUrl(selectedItem.id, selectedItem.sourceUrl); }}>Use product link</button>
            </details>
            <details className="compact-product-more"><summary>More details</summary>
            <label>Brand<input value={selectedItem.brand} onChange={(event) => updateItem(selectedItem.id, { brand: event.target.value, brandManual: true })} onBlur={(event) => updateItem(selectedItem.id, { brand: normalizeBrandDisplay(event.target.value), brandManual: true })} placeholder="Optional" /></label>
            <div className="two-col">
              <label>Colour{selectedItem.colorOptions.length > 0 ? <select value={selectedItem.color} onChange={(event) => updateItem(selectedItem.id, { color: event.target.value, colorManual: true })}>{selectedItem.colorOptions.map((color) => <option key={color} value={color}>{color}</option>)}</select> : <input value={selectedItem.color} onChange={(event) => updateItem(selectedItem.id, { color: event.target.value, colorManual: true })} placeholder="Optional" />}</label>
              <label>Size{selectedItem.sizeOptions.length > 0 ? <select value={selectedItem.size} onChange={(event) => updateItem(selectedItem.id, { size: event.target.value, sizeManual: true })}>{selectedItem.sizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</select> : <input value={selectedItem.size} onChange={(event) => updateItem(selectedItem.id, { size: event.target.value, sizeManual: true })} placeholder="Optional" />}</label>
            </div>
            {selectedItem.size && <small className="size-hint">{convertSize(selectedItem.size, 'US')}</small>}
            <label>Product link<input type="url" inputMode="url" autoComplete="url" aria-invalid={Boolean(editProductUrlError)} aria-describedby={editProductUrlError ? 'edit-product-url-error' : 'edit-product-url-hint'} value={selectedItem.sourceUrl} onChange={(event) => { setEditProductUrlError(''); updateItem(selectedItem.id, { sourceUrl: event.target.value }); }} onBlur={(event) => setEditProductUrlError(event.target.value.trim() && !normaliseProductUrl(event.target.value) ? 'Enter a valid http or https product page URL.' : '')} placeholder="https://..." />{editProductUrlError ? <span id="edit-product-url-error" className="field-error" role="alert">{editProductUrlError}</span> : <small id="edit-product-url-hint" className="form-hint">Use the retailer product page address.</small>}</label>
            <label>Notes<textarea value={selectedItem.notes} onChange={(event) => updateItem(selectedItem.id, { notes: event.target.value })} placeholder="Fit, fabric, what you’d wear it with…" /></label>
            <label className="switch-row"><input type="checkbox" checked={selectedItem.unsure} onChange={(event) => updateItem(selectedItem.id, { unsure: event.target.checked })} /> Still unsure</label>
            <label className="switch-row"><input type="checkbox" checked={Boolean(selectedItem.bought)} onChange={() => toggleBought(selectedItem)} /> Bought (Purchased)</label>
            <button type="button" onClick={() => setInspectorTab('look')}>Appearance</button></details>
        </section>}
        {selectedItem && !compactTemplateProduct && itemDetailsOpenId === selectedItem.id && inspectorTab === 'details' && (
          <section id="inspector-panel-details" className="inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-details">
            <details className="inspector-advanced"><summary>Move and size</summary><div className="board-format-section manipulation-alternatives"><div className="nudge-controls">
              <button type="button" onClick={() => updateItem(selectedItem.id, { x: selectedItem.x - 16 })} aria-label="Move product left">←</button>
              <button type="button" onClick={() => updateItem(selectedItem.id, { y: selectedItem.y - 16 })} aria-label="Move product up">↑</button>
              <button type="button" onClick={() => updateItem(selectedItem.id, { y: selectedItem.y + 16 })} aria-label="Move product down">↓</button>
              <button type="button" onClick={() => updateItem(selectedItem.id, { x: selectedItem.x + 16 })} aria-label="Move product right">→</button>
            </div><label>Product size<select value={itemScale(selectedItem)} onChange={(event) => updateItem(selectedItem.id, { scale: Number(event.target.value) })}>{![0.75, 1, 1.25, 1.5, 2].includes(itemScale(selectedItem)) && <option value={itemScale(selectedItem)}>Custom size</option>}<option value={0.75}>Small</option><option value={1}>Regular</option><option value={1.25}>Large</option><option value={1.5}>Extra large</option><option value={2}>Maximum</option></select></label>
            {board.outfits.some((outfit) => outfit.itemIds.includes(selectedItem.id)) && <button type="button" className="relayout-button" onClick={() => removeFromCurrentBoard(selectedItem.id)}>Remove from board</button>}</div></details>
            <PictureSearch key={selectedItem.id} productName={[selectedItem.brand, selectedItem.title].filter(Boolean).join(' ')} onPick={(imageUrl) => updateItem(selectedItem.id, { imageUrl, isUserImage: true })} />
            <label>Title<input value={selectedItem.title} onChange={(event) => updateItem(selectedItem.id, { title: event.target.value, titleManual: true, fieldSources: { ...selectedItem.fieldSources, title: 'user_edit' } })} /></label>
            <label>Brand<input value={selectedItem.brand} onChange={(event) => updateItem(selectedItem.id, { brand: event.target.value, brandManual: true })} onBlur={(event) => updateItem(selectedItem.id, { brand: normalizeBrandDisplay(event.target.value), brandManual: true })} placeholder="Optional" /></label>
            <div className="two-col">
              <label>Price
                <input type="number" min="0" step="any" inputMode="decimal" value={selectedItem.price ?? ''} onChange={(event) => {
                  const value = event.target.value;
                  const price = value === '' ? null : Number(value);
                  if (price !== null && (!Number.isFinite(price) || price < 0)) return;
                  const updatedAt = new Date().toISOString();
                  updateItem(selectedItem.id, { price, priceManual: price !== null, priceStale: false, currencyAssumed: false, priceEstimated: false, estimateLow: undefined, estimateHigh: undefined, priceReference: price === null ? undefined : 'Manually entered price', priceInfo: price === null ? undefined : { ...(selectedItem.priceInfo ?? {}), amount: price, currency: selectedItem.currency, source: 'user', updatedAt, verifiedAt: updatedAt, currencyAssumed: false, variantVerified: true }, resolutionStatus: price !== null && selectedItem.title && selectedItem.currency ? 'RESOLVED' : selectedItem.title || selectedItem.imageUrl ? 'PARTIAL' : 'UNRESOLVED', fieldSources: { ...selectedItem.fieldSources, ...(price === null ? {} : { price: 'user_edit', currency: 'user_edit' }) } });
                }} placeholder="Enter product price" />
              </label>
              <label>Currency
                <select value={selectedItem.currency} onChange={(event) => updateItem(selectedItem.id, { currency: event.target.value, currencyAssumed: false, priceManual: selectedItem.price !== null, fieldSources: { ...selectedItem.fieldSources, currency: 'user_edit' } })}>
                  <option value="">Choose currency</option>{currencyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <small>Changes save automatically. A manually entered price shows exactly and updates your totals. Clear it to allow store updates again.</small>
            <div className="two-col">
              <label>Colour{selectedItem.colorOptions.length > 0 ? <select value={selectedItem.color} onChange={(event) => updateItem(selectedItem.id, { color: event.target.value, colorManual: true })}>{selectedItem.colorOptions.map((color) => <option key={color} value={color}>{color}</option>)}</select> : <input value={selectedItem.color} onChange={(event) => updateItem(selectedItem.id, { color: event.target.value, colorManual: true })} placeholder="Optional" />}</label>
              <label>Size{selectedItem.sizeOptions.length > 0 ? <select value={selectedItem.size} onChange={(event) => updateItem(selectedItem.id, { size: event.target.value, sizeManual: true })}>{selectedItem.sizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</select> : <input value={selectedItem.size} onChange={(event) => updateItem(selectedItem.id, { size: event.target.value, sizeManual: true })} placeholder="Optional" />}</label>
            </div>
            {selectedItem.size && <small className="size-hint">{convertSize(selectedItem.size, 'US')}</small>}
            <label>Product link<input type="url" inputMode="url" autoComplete="url" aria-invalid={Boolean(editProductUrlError)} aria-describedby={editProductUrlError ? 'edit-product-url-error' : 'edit-product-url-hint'} value={selectedItem.sourceUrl} onChange={(event) => { setEditProductUrlError(''); updateItem(selectedItem.id, { sourceUrl: event.target.value }); }} onBlur={(event) => setEditProductUrlError(event.target.value.trim() && !normaliseProductUrl(event.target.value) ? 'Enter a valid http or https product page URL.' : '')} placeholder="https://..." />{editProductUrlError ? <span id="edit-product-url-error" className="field-error" role="alert">{editProductUrlError}</span> : <small id="edit-product-url-hint" className="form-hint">Use the retailer product page address.</small>}</label>
            <label>Notes<textarea value={selectedItem.notes} onChange={(event) => updateItem(selectedItem.id, { notes: event.target.value })} placeholder="Fit, fabric, what you’d wear it with…" /></label>
            <label className="switch-row"><input type="checkbox" checked={selectedItem.unsure} onChange={(event) => updateItem(selectedItem.id, { unsure: event.target.checked })} /> Still unsure</label>
            <label className="switch-row"><input type="checkbox" checked={Boolean(selectedItem.locked)} onChange={(event) => updateItem(selectedItem.id, { locked: event.target.checked })} /> {board.outfits.some((outfit) => outfit.itemIds.includes(selectedItem.id)) ? 'Lock item to board' : 'Lock position'}</label>
            <label className="switch-row"><input type="checkbox" checked={Boolean(selectedItem.bought)} onChange={() => toggleBought(selectedItem)} /> Bought (Purchased)</label>
          </section>
        )}

        {selectedItem && itemDetailsOpenId === selectedItem.id && inspectorTab === 'look' && <section id="inspector-panel-look" className="inspector-look inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-look">
          {compactTemplateProduct && <button type="button" onClick={() => setInspectorTab('details')}>← Product details</button>}<h3>Style</h3>
          <div className="format-options">{itemStyles.map(style=><button key={style.id} className={selectedItemPresentation?.preset===style.id?'is-active':''} onClick={()=>updateItemPresentation(selectedItem,{preset:style.id})}>{style.name}</button>)}</div>
          <label>Image shape<select value={selectedItemPresentation?.shape??'none'} onChange={event=>updateItemPresentation(selectedItem,{shape:event.target.value as ItemPresentation['shape']})}>{imageShapes.map(shape=><option key={shape.id} value={shape.id}>{shape.name}</option>)}</select></label>
          <label>Text alignment<select value={selectedItemPresentation?.textAlign??'center'} onChange={event=>updateItemPresentation(selectedItem,{textAlign:event.target.value==='left'?'left':'center'})}><option value="left">Left</option><option value="center">Centre</option></select></label>
          <label>Text size<select value={selectedItemPresentation?.titleSize??'regular'} onChange={event=>{const size=event.target.value==='large'?'large':'regular';updateItemPresentation(selectedItem,{titleSize:size,priceSize:size});}}><option value="regular">Regular</option><option value="large">Large</option></select></label>
          <details className="inspector-advanced"><summary>Advanced</summary><div>
            <label>Font colour<input type="color" value={selectedItemPresentation?.textColor||'#2f2925'} onChange={event=>updateItemPresentation(selectedItem,{textColor:event.target.value})}/></label>
            <button type="button" onClick={()=>updateItemPresentation(selectedItem,{textColor:''})}>Use style default</button>
            <label>Image fit<select value={selectedItemPresentation?.imageFit??'contain'} onChange={event=>updateItemPresentation(selectedItem,{imageFit:event.target.value==='cover'?'cover':'contain'})}><option value="contain">Natural fit</option><option value="cover">Fill frame</option></select></label>
            <label><input type="checkbox" checked={Boolean(selectedItemPresentation?.showBrand)} onChange={event=>updateItemPresentation(selectedItem,{showBrand:event.target.checked})}/> Show brand</label>
            <label><input type="checkbox" checked={Boolean(selectedItemPresentation?.showAvailability)} onChange={event=>updateItemPresentation(selectedItem,{showAvailability:event.target.checked})}/> Show availability</label>
          </div></details>
          {selectedItem.imageOptions&&selectedItem.imageOptions.length>1&&<details className="inspector-advanced"><summary>Image options</summary><div><button className="match-button" onClick={()=>setImagePicker({itemId:selectedItem.id,imageUrls:selectedItem.imageOptions??[],status:'ready',message:'Choose the product image you want on your board.'})}>Choose image</button></div></details>}
          {selectedItem.sourceUrl&&<details className="inspector-advanced"><summary>Advanced product actions</summary><div><button className="match-button" onClick={()=>void hydrateItemFromUrl(selectedItem.id,selectedItem.sourceUrl)}>Refresh product details</button><button className="match-button" onClick={()=>setAlternativeItemId(selectedItem.id)}>Find alternatives</button></div></details>}
        </section>}

        {activeBoardElement && selectedBoardElement && activeOutfit && inspectorTab === 'details' && (
          <section id="inspector-panel-details" className="inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-details">
            {activeBoardElement.type === 'text' && <>
              <label>Text<textarea disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} value={activeBoardElement.content ?? ''} maxLength={180} onChange={(event) => updateBoardElement(activeOutfit.id, activeBoardElement.id, { content: event.target.value })} /></label>
            </>}
            <label className="switch-row"><input type="checkbox" disabled={board.locked||activeOutfit.locked} checked={Boolean(activeBoardElement.locked)} onChange={(event) => updateBoardElement(activeOutfit.id, activeBoardElement.id, { locked: event.target.checked })} /> Lock position to board</label>
            <details className="inspector-advanced"><summary>Advanced</summary><div>
            <div className="two-col"><label>Width<input type="number" disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} min="44" value={Math.round(activeBoardElement.width)} onChange={(event) => updateBoardElement(activeOutfit.id, activeBoardElement.id, { width: Math.max(44, Number(event.target.value) || 44) })} /></label><label>Height<input type="number" disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} min="34" value={Math.round(activeBoardElement.height)} onChange={(event) => updateBoardElement(activeOutfit.id, activeBoardElement.id, { height: Math.max(34, Number(event.target.value) || 34) })} /></label></div>
            <label>Rotation<input type="range" disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} min="-180" max="180" value={activeBoardElement.rotation ?? 0} onChange={(event) => updateBoardElement(activeOutfit.id, activeBoardElement.id, { rotation: Number(event.target.value) })} /></label>
            <div className="element-actions">
              <button onClick={() => updateBoardElement(activeOutfit.id, activeBoardElement.id, { zIndex: Math.min(20, (activeBoardElement.zIndex ?? 1) + 1) })}>Move forward</button>
              <button onClick={() => updateBoardElement(activeOutfit.id, activeBoardElement.id, { zIndex: Math.max(0, (activeBoardElement.zIndex ?? 1) - 1) })}>Move backward</button>
              <button onClick={() => updateBoardElement(activeOutfit.id, activeBoardElement.id, { zIndex: 20 })}>Bring to front</button>
              <button onClick={() => updateBoardElement(activeOutfit.id, activeBoardElement.id, { zIndex: 0 })}>Send to back</button>
            </div>
            </div></details>
          </section>
        )}

        {activeBoardElement && selectedBoardElement && activeOutfit && inspectorTab === 'look' && <section id="inspector-panel-look" className="inspector-look inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-look">
          <h3>Look</h3>
          {activeBoardElement.type==='text'&&<>
            <label>Font style<select disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} value={activeBoardElement.textPreset??'clean'} onChange={event=>updateBoardElement(activeOutfit.id,activeBoardElement.id,{textPreset:event.target.value as BoardElement['textPreset']})}><option value="clean">Clean</option><option value="soft">Soft</option><option value="bold">Bold</option><option value="technical">Technical</option><option value="elegant">Elegant</option></select></label>
            <label>Text size<select disabled={board.locked||activeOutfit.locked||activeBoardElement.locked} value={activeBoardElement.textSize??'medium'} onChange={event=>updateBoardElement(activeOutfit.id,activeBoardElement.id,{textSize:event.target.value as BoardElement['textSize']})}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
            <label>Alignment<select value={activeBoardElement.textAlign??'left'} onChange={event=>updateBoardElement(activeOutfit.id,activeBoardElement.id,{textAlign:event.target.value as BoardElement['textAlign']})}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
          </>}
          {activeBoardElement.type!=='image'&&<label>Colour<input type="color" value={activeBoardElement.color??'#51473f'} onChange={event=>updateBoardElement(activeOutfit.id,activeBoardElement.id,{color:event.target.value})}/></label>}
        </section>}

        {activeOutfit && !selectedItem && !activeBoardElement && inspectorTab === 'details' && (
          <section id="inspector-panel-details" className="inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-details">
            <div className="board-format-section manipulation-alternatives"><strong>Move board and products</strong><div className="nudge-controls">
              <button type="button" onClick={() => nudgeBoard(activeOutfit.id, -16, 0)} aria-label="Move board left">←</button>
              <button type="button" onClick={() => nudgeBoard(activeOutfit.id, 0, -16)} aria-label="Move board up">↑</button>
              <button type="button" onClick={() => nudgeBoard(activeOutfit.id, 0, 16)} aria-label="Move board down">↓</button>
              <button type="button" onClick={() => nudgeBoard(activeOutfit.id, 16, 0)} aria-label="Move board right">→</button>
            </div></div>
            <label>Board title<input value={activeOutfit.name} onChange={(event) => updateOutfit(activeOutfit.id, { name: event.target.value })} /></label>
            {(activeOutfit.elements ?? []).some((element) => element.type === 'text') && <div className="board-format-section template-text-fields"><strong>Template text</strong><small>Edit any text included with this template.</small>
              {(activeOutfit.elements ?? []).filter((element) => element.type === 'text').map((element) => <label key={element.id}>Text<textarea value={element.content ?? ''} onChange={(event) => updateBoardElement(activeOutfit.id, element.id, { content: event.target.value })} /></label>)}
            </div>}
            <div className="board-format-section"><strong>Add board elements</strong><small>These stay independent and editable.</small>
              <div className="element-actions"><button onClick={() => addTextElement(activeOutfit)}>Add text</button></div>
            </div>
            <div className="board-format-section"><strong>Board total</strong><span>{priceSummary(board.items.filter(i=>activeOutfit.itemIds.includes(i.id)),userSettings.preferredCurrency,exchangeRates).value}</span></div>
            <div className="board-format-section"><strong>Scale contents</strong><small>Change sizes and spacing without resizing the board. Unlock all contents first.</small><div className="element-actions"><button type="button" disabled={board.locked||activeOutfit.locked} onClick={()=>scaleBoardContents(activeOutfit,.9)}>Scale down 10%</button><button type="button" disabled={board.locked||activeOutfit.locked} onClick={()=>scaleBoardContents(activeOutfit,1.1)}>Scale up 10%</button></div></div>
            <div className="board-format-section"><strong>Re-layout products</strong><small>Moves products only when you click Re-layout.</small>
              <select aria-label="Board layout" value={layoutChoice} onChange={(event) => setLayoutChoice(event.target.value as LayoutPreset)}>{layoutPresets.map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}</select>
              <button className="relayout-button" onClick={() => relayoutBoard(activeOutfit, layoutChoice)}>Re-layout</button>
            </div>
            {activeOutfit.presentation?.layoutPreset === 'routine-steps' && activeOutfit.itemIds.length > 0 && <div className="board-format-section routine-order"><strong>Your routine steps</strong>{activeOutfit.itemIds.map((id, index) => {
              const item = board.items.find((candidate) => candidate.id === id);
              if (!item) return null;
              return <div key={id}><span>{index + 1}. {item.title}</span><button disabled={index === 0} onClick={() => moveRoutineStep(activeOutfit, id, -1)} aria-label={`Move ${item.title} up`}>↑</button><button disabled={index === activeOutfit.itemIds.length - 1} onClick={() => moveRoutineStep(activeOutfit, id, 1)} aria-label={`Move ${item.title} down`}>↓</button></div>;
            })}</div>}
            <button className="set-budget-inspector" onClick={() => openBudgetEditor(activeOutfit)}>{activeOutfit.budget === null ? 'Set budget' : 'Change budget'}</button>
            {activeOutfit.budget !== null && <button className="remove-budget" onClick={() => { updateOutfit(activeOutfit.id, { budget: null, budgetCurrency: undefined }); setBudgetEditorId(null); }}>Remove budget</button>}
            <p className="hint">Holds {activeOutfit.itemIds.length} pieces.</p>
          </section>
        )}

        {activeOutfit && !selectedItem && !activeBoardElement && inspectorTab === 'look' && <section id="inspector-panel-look" className="inspector-look inspector-tabpanel" role="tabpanel" aria-labelledby="inspector-tab-look">
          <h3>Board look</h3>
          <label>Theme<select value={activeOutfit.presentation?.templateId ?? 'default'} onChange={event=>restyleBoard(activeOutfit,event.target.value as BoardTemplateId)}>{boardTemplates.map(template=><option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
          <label>Background<select aria-label="Background" value={activeOutfit.presentation?.backgroundPreset ?? 'paper'} onChange={event=>updateOutfit(activeOutfit.id,{presentation:{...activeOutfit.presentation,backgroundPreset:event.target.value as BoardPresentation['backgroundPreset'],customBackgroundColor:undefined}})}><option value="paper">Paper</option><option value="white">White</option><option value="blush">Pale pink</option><option value="cream">Cream</option><option value="grey">Soft grey</option><option value="charcoal">Charcoal</option><option value="sage">Muted green</option><option value="blue">Pale blue</option><option value="lavender">Lavender</option><option value="yellow">Soft yellow</option></select></label>
          <label>Pattern<select value={activeOutfit.presentation?.patternPreset ?? 'none'} onChange={event=>updateOutfit(activeOutfit.id,{presentation:{...activeOutfit.presentation,patternPreset:event.target.value as BoardPresentation['patternPreset']}})}><option value="none">None</option><option value="dots">Tiny dots</option><option value="grid">Fine grid</option><option value="stripes">Thin stripes</option><option value="checks">Subtle checks</option><option value="sparkles">Tiny sparkles</option><option value="paper">Paper texture</option></select></label>
          <details className="inspector-advanced"><summary>Advanced</summary><div>
            <div className="two-col"><label>Title font<select value={activeOutfit.styleOverrides?.titleFont ?? ''} onChange={event=>updateBoardStyleOverride(activeOutfit,'titleFont',event.target.value?event.target.value as BoardStyleOverrides['titleFont']:undefined)}><option value="">Theme default</option><option value="sans">Clean sans</option><option value="soft">Soft sans</option><option value="serif">Elegant serif</option><option value="mono">Technical mono</option></select></label><label>Title size<select value={activeOutfit.styleOverrides?.titleSize ?? ''} onChange={event=>updateBoardStyleOverride(activeOutfit,'titleSize',event.target.value?event.target.value as BoardStyleOverrides['titleSize']:undefined)}><option value="">Theme default</option><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label></div>
            <label>Title alignment<select aria-label="Title alignment" value={activeOutfit.styleOverrides?.titleAlign ?? ''} onChange={event=>updateBoardStyleOverride(activeOutfit,'titleAlign',event.target.value?event.target.value as BoardStyleOverrides['titleAlign']:undefined)}><option value="">Theme default</option><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
            <div className="board-color-row"><label>Title colour<input type="color" value={activeOutfit.styleOverrides?.titleColor ?? '#342d29'} onChange={event=>updateBoardStyleOverride(activeOutfit,'titleColor',event.target.value)}/></label><button onClick={()=>updateBoardStyleOverride(activeOutfit,'titleColor',undefined)}>Use theme</button></div>
            <div className="board-color-row"><label>Border colour<input type="color" value={activeOutfit.styleOverrides?.borderColor ?? activeOutfit.color ?? boardPalette[0]} onChange={event=>updateBoardStyleOverride(activeOutfit,'borderColor',event.target.value)}/></label><button onClick={()=>updateBoardStyleOverride(activeOutfit,'borderColor',undefined)}>Use theme</button></div>
            <div className="two-col"><label>Border<select value={activeOutfit.styleOverrides?.borderStyle ?? ''} onChange={event=>updateBoardStyleOverride(activeOutfit,'borderStyle',event.target.value?event.target.value as BoardStyleOverrides['borderStyle']:undefined)}><option value="">Theme default</option><option value="none">None</option><option value="solid">Solid</option><option value="dashed">Dashed</option></select></label><label>Corners<select value={activeOutfit.styleOverrides?.corners ?? ''} onChange={event=>updateBoardStyleOverride(activeOutfit,'corners',event.target.value?event.target.value as BoardStyleOverrides['corners']:undefined)}><option value="">Theme default</option><option value="square">Square</option><option value="soft">Soft</option><option value="rounded">Rounded</option></select></label></div>
            <label>Default product style<select value={activeOutfit.presentation?.defaultItemPresentation?.preset ?? 'compact'} onChange={event=>updateOutfit(activeOutfit.id,{presentation:{...activeOutfit.presentation,defaultItemPresentation:{...activeOutfit.presentation?.defaultItemPresentation,preset:event.target.value as ItemPresentation['preset']}}})}>{itemStyles.map(style=><option key={style.id} value={style.id}>{style.name}</option>)}</select></label>
            <label>Default image shape<select value={activeOutfit.presentation?.defaultItemPresentation?.shape ?? 'none'} onChange={event=>updateOutfit(activeOutfit.id,{presentation:{...activeOutfit.presentation,defaultItemPresentation:{...activeOutfit.presentation?.defaultItemPresentation,shape:event.target.value as ItemPresentation['shape']}}})}>{imageShapes.map(shape=><option key={shape.id} value={shape.id}>{shape.name}</option>)}</select></label>
            {activeOutfit.presentation?.backgroundImage&&<button type="button" onClick={()=>updateOutfit(activeOutfit.id,{presentation:{...activeOutfit.presentation,backgroundImage:undefined}})}>Remove background image</button>}
          </div></details>
        </section>}

        {selectedIds.length > 0 && (
          <button className={`make-look ${compactTemplateProduct ? 'compact-hidden-action' : ''}`} onClick={createOutfit}>✦ Make a board with {selectedIds.length} pieces</button>
        )}
      </aside>}

      {isAdding && (
        <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setIsAdding(false); }}>
          <div className="add-modal add-product-modal" role="dialog" aria-modal="true" aria-labelledby="add-product-title" onMouseDown={(event) => event.stopPropagation()}>
          <form className="add-product-form" noValidate onSubmit={(event) => { event.preventDefault(); void addItem(); }}>
            <div className="modal-heading"><div><span className="eyebrow">ADD A PRODUCT</span><h2 id="add-product-title">Paste a product link.</h2></div><button type="button" aria-label="Close add product" onClick={() => setIsAdding(false)}>×</button></div>
            <label className="primary-link-field">Paste product link<input className="paste-link-field" required type="text" inputMode="url" autoComplete="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Paste product link" aria-invalid={Boolean(addUrlError)} aria-describedby={addUrlError ? 'add-url-error' : 'add-url-hint'} value={draft.sourceUrl}  onPaste={(event) => { const text = event.clipboardData.getData('text/uri-list') || event.clipboardData.getData('text/plain'); const value = text.trim().replace(/\s+/g,' '); if (value) { event.preventDefault(); setAddUrlError(''); setDraft((current) => ({ ...current, sourceUrl: value })); } }} onChange={(event) => { setAddUrlError(''); setDraft((current) => ({ ...current, sourceUrl: event.target.value })); }} placeholder="Tap here to paste your copied link" />{addUrlError ? <span id="add-url-error" className="field-error" role="alert">{addUrlError}</span> : <span id="add-url-hint" className="form-hint">On a phone, press and hold the box to paste. On a computer, press Ctrl or Cmd + V.</span>}</label>
            <button className="paste-clipboard-button" type="button" onClick={() => void pasteLinkFromClipboard()}>Paste from clipboard</button>
            <p className="modal-note">We’ll read product details automatically. You can also edit details manually below.</p>
            {board.outfits.length>0 && <label className="add-destination">Place on<select aria-label="Place product on" value={addDestinationId} onChange={event=>setAddDestinationId(event.target.value)}><option value="">Free canvas</option>{board.outfits.map(o=><option key={o.id} value={o.id} disabled={o.locked}>{o.name}{o.locked?' (locked)':''}</option>)}</select></label>}
            <button className="submit-button" type="submit">{addDestinationId?'Add to board':'Add product'}</button>
            <button className="manual-toggle" type="button" onClick={() => setIsManual((current) => !current)}>{isManual ? 'Hide manual details' : 'Add details manually instead'}</button>
            {isManual && <div className="manual-fields">
              <div className="two-col"><label>Name<input autoComplete="off" value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Linen trousers" /></label><label>Brand<input autoComplete="organization" value={draft.brand} onChange={(event) => setDraft((current) => ({ ...current, brand: event.target.value }))} placeholder="Zara" /></label></div>
              <div className="two-col"><label>Price<input type="number" min="0" step="any" inputMode="decimal" value={draft.price} onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))} placeholder="89" /></label><label>Currency<select aria-label="Currency" value={draft.currency} onChange={(event) => setDraft((current) => ({ ...current, currency: event.target.value }))}>{currencyOptions.map((c) => <option key={c} value={c}>{c}</option>)}</select></label></div>
              <div className="two-col"><label>Colour<input value={draft.color} onChange={(event) => setDraft((current) => ({ ...current, color: event.target.value }))} placeholder="Navy" /></label><label>Size<input value={draft.size} onChange={(event) => setDraft((current) => ({ ...current, size: event.target.value }))} placeholder="M" /></label></div>
            </div>}
          </form>
          </div>
        </div>
      )}
      {replacingPlaceholderId && (() => {
        const placeholderItem = board.items.find((item) => item.id === replacingPlaceholderId && item.placeholder);
        if (!placeholderItem) return null;
        return <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setReplacingPlaceholderId(null); }}>
          <div className="add-modal placeholder-replace-modal" role="dialog" aria-modal="true" aria-label={`Replace ${placeholderItem.placeholder?.label}`} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-heading"><div><span className="eyebrow">FILL THIS SPOT</span><h2>{placeholderItem.placeholder?.label}</h2></div><button type="button" onClick={() => setReplacingPlaceholderId(null)} aria-label="Close placeholder">×</button></div>
            <form onSubmit={(event) => { event.preventDefault(); replacePlaceholderWithUrl(); }}>
              <label className="primary-link-field">Paste product link<input autoFocus value={placeholderDraft.url} onChange={(event) => setPlaceholderDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://retailer.com/product" /></label>
              <button className="submit-button" type="submit" disabled={!normaliseProductUrl(placeholderDraft.url)}>Use product link</button>
            </form>
          </div>
        </div>;
      })()}
      {processingLabel && <div className="processing-toast" role="status" aria-live="polite">✦ {processingLabel}</div>}
      {quickAdd && touchScreen && <form className="quick-add is-slim" aria-label="Add a product link" onPointerDown={(event) => event.stopPropagation()} onPointerMove={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()} onSubmit={submitQuickAdd}>
        <p><label htmlFor="quick-add-url">Add to {board.outfits.find((outfit) => outfit.id === quickAdd.boardId)?.name ?? 'your canvas'}</label>
          {!quickAdd.boardId && <button type="button" onClick={() => { createNewBoard(quickAdd.position); setQuickAdd(null); }}>or new board here</button>}
          {clipboard && <button type="button" onClick={() => applyClipboard(quickAdd.position, quickAdd.boardId)}>{clipboard.cut ? 'Paste cut products' : 'Paste copied products'}</button>}</p>
        <div><input id="quick-add-url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} value={quickAddUrl} onChange={(event) => { setQuickAddError(''); setQuickAddUrl(event.target.value); }} placeholder="Product link" aria-describedby={quickAddError ? 'quick-add-error' : undefined} />
          {quickAddUrl.trim() ? <button type="submit">Add</button> : <button type="button" onClick={() => void pasteQuickAddClipboard()}>Paste</button>}
          <button type="button" className="plain" aria-label="Close" onClick={() => setQuickAdd(null)}>×</button></div>
        {quickAddError && <small id="quick-add-error" className="quick-add-error" role="alert">{quickAddError}</small>}
      </form>}
      {quickAdd && !touchScreen && <form className="quick-add" aria-label="Add a product link" style={{...floatingPosition(quickAdd.x, quickAdd.y, 340, 230), '--quick-left': floatingPosition(quickAdd.x,quickAdd.y,340,230).left+'px', '--quick-top': floatingPosition(quickAdd.x,quickAdd.y,340,230).top+'px'} as CSSProperties} onPointerDown={(event) => event.stopPropagation()} onPointerMove={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()} onSubmit={submitQuickAdd}>
        <div className="quick-add-heading"><strong>Add a product</strong><button type="button" aria-label="Close paste panel" onClick={() => setQuickAdd(null)}>×</button></div>
        <label className="sr-only" htmlFor="quick-add-url">Product link</label>
        {clipboard && <button className="paste-products-action" type="button" onClick={()=>applyClipboard(quickAdd.position,quickAdd.boardId)}>{clipboard.cut?'Paste cut products':'Paste copied products'}</button>}
        <input id="quick-add-url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} value={quickAddUrl} onChange={(event) => { setQuickAddError(''); setQuickAddUrl(event.target.value); }} onPaste={(event) => { const text = event.clipboardData.getData('text/uri-list') || event.clipboardData.getData('text/plain'); const value = text.trim().replace(/\s+/g,' '); if (value) { event.preventDefault(); setQuickAddError(''); setQuickAddUrl(value); } }} placeholder="Paste product link" aria-label="Paste product link" aria-describedby={quickAddError ? 'quick-add-error' : undefined} aria-invalid={Boolean(quickAddError)} />
        {quickAddError && <small id="quick-add-error" className="quick-add-error" role="alert">{quickAddError}</small>}
        {board.outfits.length>0 && <label className="add-destination">Place on<select aria-label="Place product on" value={quickAdd.boardId??''} onChange={event=>setQuickAdd(q=>q?{...q,boardId:event.target.value}:q)}><option value="">Free canvas</option>{board.outfits.map(o=><option key={o.id} value={o.id} disabled={o.locked}>{o.name}{o.locked?' (locked)':''}</option>)}</select></label>}
        <div className="quick-add-actions"><button type="button" onClick={() => void pasteQuickAddClipboard()}>Paste from clipboard</button>
        <button type="submit" disabled={!quickAddUrl.trim()}>Add item</button></div>
        <div className="quick-add-secondary"><button type="button" onClick={()=>{createNewBoard(quickAdd.position);setQuickAdd(null);}}>New board</button><button type="button" onClick={()=>{setMultiSelectMode(true);setQuickAdd(null);}}>Select multiple</button></div>
      </form>}
      {isFinding && <FindProduct products={findable} onClose={() => setIsFinding(false)} onPick={showProduct} />}
      {itemMenu && (() => {
        const item = board.items.find((candidate) => candidate.id === itemMenu.id);
        if (!item) return null;
        if (item.placeholder) return <div className="item-menu" role="group" aria-label="Empty product actions" style={floatingPosition(itemMenu.x, itemMenu.y, 240, 200)}>
          {contextSheetGrip()}<span>{item.placeholder.label}</span>
          {board.locked?<button onClick={()=>setBoard(c=>({...c,locked:false}))}>Unlock canvas</button>:board.outfits.some(o=>o.locked&&o.itemIds.includes(item.id))?<button onClick={()=>{const parent=board.outfits.find(o=>o.locked&&o.itemIds.includes(item.id));if(parent)updateOutfit(parent.id,{locked:false});}}>Unlock board</button>:item.locked?<button onClick={()=>{updateItem(item.id,{locked:false});setItemMenu(null);}}>Unlock</button>:null}
          <button disabled={Boolean(item.locked||board.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(item.id)))} onClick={() => openPlaceholder(item)}>Replace item</button>
          {!board.locked&&!board.outfits.some(o=>o.locked&&o.itemIds.includes(item.id))&&<details className="menu-advanced compact-item-actions"><summary>More actions</summary><div>
            <button onClick={createBoardFromSelection}>Make board</button>
            {board.outfits.some(o=>!o.locked&&!o.itemIds.includes(item.id))&&<label className="board-select"><select aria-label="Move to board" defaultValue="" onChange={event=>{if(event.target.value)addToBoard(item.id,event.target.value);}}><option value="" disabled>Move to board</option>{board.outfits.filter(o=>!o.locked&&!o.itemIds.includes(item.id)).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
            {!item.locked&&board.outfits.some(o=>o.itemIds.includes(item.id))&&<button onClick={()=>removeFromCurrentBoard(item.id)}>Remove from board</button>}
            <button onClick={()=>copySelection([item.id])}>Copy</button><button onClick={()=>duplicateItem(item)}>Duplicate</button>
          </div></details>}
          <button className="delete-selection" onClick={() => { removeItem(item.id); setItemMenu(null); }}>Delete placeholder</button>
        </div>;
        const currentBoard = board.outfits.find((outfit) => outfit.itemIds.includes(item.id));
        const isInBoard = Boolean(currentBoard);
        const protectedItem=Boolean(item.locked||currentBoard?.locked||board.locked);
        const itemPresentation = resolveItemPresentation(currentBoard?.presentation, item.presentation);
        const availableBoards = board.outfits.filter((outfit) => !outfit.itemIds.includes(item.id));
        return <div className="item-menu" role="group" aria-label="Product actions" style={floatingPosition(itemMenu.x, itemMenu.y, 220, 320)}>
          {contextSheetGrip()}<span>{cardProductTitle(item)}</span>
          {!protectedItem && productLink(item.sourceUrl) && !item.isLoading && (!item.imageUrl || !hasValidProductPrice(item.price,item.currency)) && <button onClick={()=>{setItemMenu(null);void hydrateItemFromUrl(item.id,item.sourceUrl);}}>Retry product import</button>}
          {board.locked?<button onClick={()=>setBoard(c=>({...c,locked:false}))}>Unlock canvas</button>:currentBoard?.locked?<button onClick={()=>updateOutfit(currentBoard.id,{locked:false})}>Unlock board</button>:item.locked?<button onClick={()=>{updateItem(item.id,{locked:false});setItemMenu(null);}}>Unlock</button>:null}
          <button className="purchase-state-action" onClick={() => { toggleBought(item); setItemMenu(null); }}>{item.bought ? 'Mark as unbought' : 'Mark as bought'}</button>
          <div className="context-primary">{!protectedItem&&<button onClick={() => { updateItem(item.id, { locked: true }); setItemMenu(null); }}>Lock</button>}<button disabled={protectedItem} onClick={()=>{setSelectedIds([item.id]);setInspectorTab('details');setItemDetailsOpenId(item.id);setItemMenu(null);}}>Edit</button></div>
          {!board.locked && !currentBoard?.locked && availableBoards.length > 0 && <label className="board-select"><select aria-label="Move to board" defaultValue="" onChange={(event) => { if (event.target.value) { addToBoard(item.id, event.target.value); setItemMenu(null); } }}><option value="" disabled>{isInBoard?'Move to board':'Add to board'}</option>{availableBoards.map((outfit) => <option key={outfit.id} value={outfit.id}>{outfit.name}</option>)}</select></label>}
          {!protectedItem && !hasValidProductPrice(item.price, item.currency) && !item.isLoading && <button onClick={() => openProductPriceEditor(item.id)}>Add price</button>}
          {!protectedItem && productLink(item.sourceUrl) && hasValidProductPrice(item.price, item.currency) && !item.isLoading && <button onClick={() => { setItemMenu(null); void checkPrice(item); }}>Check price now</button>}
          {!protectedItem && isInBoard && <button onClick={() => {removeFromCurrentBoard(item.id);setItemMenu(null);}}>Remove from board</button>}
          <details className="menu-advanced compact-item-actions"><summary>More actions</summary><div>
          <button disabled={Boolean(board.locked||currentBoard?.locked)} onClick={createBoardFromSelection}>Make board</button>
          <button disabled={Boolean(item.locked||board.locked||currentBoard?.locked)} onClick={()=>copySelection([item.id],true)}>Cut</button><button onClick={()=>copySelection([item.id])}>Copy</button><button disabled={board.locked} onClick={()=>duplicateItem(item)}>Duplicate</button>
          <div className="item-size-stepper" aria-label="Resize product"><button type="button" aria-label="Make item smaller" disabled={Boolean(item.locked || board.locked)} onClick={() => updateItem(item.id, { scale: itemScale(item) * .85 })}>− Size</button><button type="button" aria-label="Make item larger" disabled={Boolean(item.locked || board.locked)} onClick={() => updateItem(item.id, { scale: Math.min(2.5, itemScale(item) + .1) })}>+ Size</button></div>
          <button disabled={protectedItem} onClick={() => { setSelectedIds([item.id]); setInspectorTab('details'); setItemDetailsOpenId(item.id); setItemMenu(null); if(currentBoard?.presentation?.layeredTemplate) requestAnimationFrame(()=>document.querySelector<HTMLDetailsElement>('.compact-product-replace')?.setAttribute('open','')); }}>Replace product</button>
          <button disabled={protectedItem} onClick={() => { updateItemPresentation(item, { showName: !itemPresentation.showName }); setItemMenu(null); }}>{itemPresentation.showName ? 'Hide name' : 'Show name'}</button>
          <button disabled={protectedItem} onClick={() => { updateItemPresentation(item, { showPrice: !itemPresentation.showPrice }); setItemMenu(null); }}>{itemPresentation.showPrice ? 'Hide price' : 'Show price'}</button>
          {productLink(item.sourceUrl) && <a href={productLink(item.sourceUrl)} target="_blank" rel="noreferrer">Open product</a>}
          <details className="menu-advanced"><summary>Link and image</summary><div>
            {item.imageUrl && <button onClick={() => { void (navigator.clipboard?.writeText(item.imageUrl)??Promise.reject(new Error("Clipboard unavailable"))).catch(()=>announceCanvasAction('Clipboard unavailable.')); setItemMenu(null); }}>Copy image address</button>}
            {item.sourceUrl && <button onClick={() => { void (navigator.clipboard?.writeText(item.sourceUrl)??Promise.reject(new Error("Clipboard unavailable"))).catch(()=>announceCanvasAction('Clipboard unavailable.')); setItemMenu(null); }}>Copy raw product link</button>}
          </div></details>
          </div></details>
          <button className="menu-danger" onClick={() => { selectedIds.length > 1 ? deleteMultiple() : requestDeletion([item.id]); setItemMenu(null); }}>Delete</button>
        </div>;
      })()}
      {boardMenu && (() => {
        const outfit = board.outfits.find((candidate) => candidate.id === boardMenu.id);
        if (!outfit) return null;
        const defaults = resolveItemPresentation(outfit.presentation, outfit.presentation?.defaultItemPresentation);
        const members=board.items.filter(item=>outfit.itemIds.includes(item.id));
        const pricesVisible=members.length?members.some(item=>resolveItemPresentation(outfit.presentation,item.presentation).showPrice):defaults.showPrice;
        const updateBoardLabels = (change: ItemPresentation) => setBoard((current) => ({
          ...current,
          outfits: current.outfits.map((candidate) => candidate.id === outfit.id ? { ...candidate, presentation: { ...candidate.presentation,
            defaultItemPresentation: { ...candidate.presentation?.defaultItemPresentation, ...change } } } : candidate),
          items: current.items.map((candidate) => outfit.itemIds.includes(candidate.id)
            ? { ...candidate, presentation: { ...candidate.presentation, ...change } }
            : candidate),
        }));
        return <div className="board-menu" role="group" aria-label="Board actions" style={floatingPosition(boardMenu.x, boardMenu.y, 200, 310)}>
          {contextSheetGrip()}<span>{validSelectedBoardIds.length>1?`${validSelectedBoardIds.length} boards selected`:outfit.name}</span>
          {validSelectedBoardIds.length<2 && outfit.copiedFrom && <small className="copied-from">Copied from {outfit.copiedFrom}</small>}
          {board.locked?<button onClick={()=>setBoard(c=>({...c,locked:false}))}>Unlock canvas</button>:outfit.locked?<button onClick={()=>{updateOutfit(outfit.id,{locked:false});setBoardMenu(null);}}>Unlock board</button>:null}
          {validSelectedBoardIds.length>1 && <button className="menu-danger" onClick={()=>{setBoardMenu(null);requestDeleteSelectedBoardsAndContents();}}>Delete selected boards</button>}
          <details className="menu-advanced board-edit-menu"><summary>Edit</summary><div>
            <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { setSelectedIds([]); setSelectedBoardElement(null); setActiveOutfitId(outfit.id); setInspectorTab('details'); setBoardMenu(null); }}>Edit board</button>
            <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { updateBoardLabels({ showPrice: !pricesVisible }); setBoardMenu(null); }}>{pricesVisible ? 'Hide all prices' : 'Show all prices'}</button>
          </div></details>
          {!outfit.locked&&!board.locked&&<button onClick={() => { updateOutfit(outfit.id, { locked: true }); setBoardMenu(null); }}>Lock board</button>}
          <button disabled={board.locked} onClick={()=>duplicateBoard(outfit)}>Duplicate board</button>
          <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { updateBoardLabels({ showName: !defaults.showName }); setBoardMenu(null); }}>{defaults.showName ? 'Hide all names' : 'Show all names'}</button>
          <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { startOutfitRename(outfit); setBoardMenu(null); }}>Rename</button>
          <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { openBudgetEditor(outfit); setBoardMenu(null); }}>{outfit.budget === null ? 'Set budget' : 'Edit budget'}</button>
          <details className="menu-advanced"><summary>More</summary><div>
          <button disabled={Boolean(outfit.locked||board.locked)} onClick={() => { openPasteAt(boardMenu.x, boardMenu.y); setQuickAdd(q => q ? {...q, boardId:outfit.id} : q); }}>Add product here</button>
          <button onClick={() => { dissolveBoard(outfit.id); setBoardMenu(null); }}>Dissolve board, keep products</button>
          </div></details>
          <button className="menu-danger" onClick={() => { deleteBoardAndContents(outfit.id); setBoardMenu(null); }}>Delete board</button>
        </div>;
      })()}
      {selectionMenu && <div className="selection-menu" role="group" aria-label="Selected product actions" style={floatingPosition(selectionMenu.x, selectionMenu.y, 220, 370)}>
        {contextSheetGrip()}<span>{selectedIds.length} products selected</span>
        <div className="context-primary"><button disabled={board.locked||board.items.some(i=>selectedIds.includes(i.id)&&(i.locked||board.outfits.some(o=>o.locked&&o.itemIds.includes(i.id))))} onClick={()=>copySelection(selectedIds,true)}>Cut</button><button onClick={()=>copySelection(selectedIds)}>Copy</button></div>
        {board.items.some(i=>selectedIds.includes(i.id)&&i.locked)&&<button onClick={()=>{const selected=new Set(selectedIds);setBoard(c=>({...c,items:c.items.map(i=>selected.has(i.id)?{...i,locked:false}:i)}));setSelectionMenu(null);}}>Unlock selected</button>}
        <button disabled={Boolean(board.locked||board.outfits.some(o=>o.locked&&o.itemIds.some(id=>selectedIds.includes(id))))} onClick={createBoardFromSelection}>Make board</button>
        {board.outfits.length > 0 && <label className="board-select"><select aria-label="Move selected products to a board" defaultValue="" disabled={Boolean(board.locked)} onChange={(event) => { if (event.target.value) moveSelectedToBoard(event.target.value); }}><option value="" disabled>Move to board…</option>{board.outfits.map((outfit) => <option key={outfit.id} value={outfit.id} disabled={Boolean(outfit.locked)}>{outfit.name}</option>)}</select></label>}
        {selectedIds.some(id=>board.outfits.some(o=>o.itemIds.includes(id)))&&<button disabled={Boolean(board.locked||board.items.some(i=>selectedIds.includes(i.id)&&i.locked)||board.outfits.some(o=>o.locked&&o.itemIds.some(id=>selectedIds.includes(id))))} onClick={()=>{if(removeItemsFromBoards(selectedIds))setSelectionMenu(null);}}>Remove from board</button>}
        <button onClick={() => { const selected = new Set(selectedIds); setBoard((current) => ({ ...current, items: current.items.map((item) => selected.has(item.id) ? { ...item, locked: true } : item) })); setSelectionMenu(null); }}>Lock selected</button>
        <button disabled={Boolean(board.locked)} onClick={duplicateSelected}>Duplicate selected</button>
        <button className="delete-selection" onClick={deleteMultiple}>Delete all selected items</button>
        <button onClick={clearCanvasSelection}>Done</button>
      </div>}
      {budgetEditorId && (() => {
        const outfit = board.outfits.find((candidate) => candidate.id === budgetEditorId);
        if (!outfit) return null;
        return <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setBudgetEditorId(null); }}>
          <div className="add-modal budget-modal" role="dialog" aria-modal="true" aria-labelledby="budget-title" onMouseDown={(event) => event.stopPropagation()}>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            const amount = Number.parseFloat(budgetDraft);
            if (!Number.isFinite(amount) || amount <= 0) { setBudgetError('Enter a budget greater than zero.'); return; }
            setBudgetError('');
            updateOutfit(outfit.id, { budget: amount, budgetCurrency: budgetCurrencyDraft });
            setBudgetEditorId(null);
          }}>
            <div className="modal-heading"><div><span className="eyebrow">BOARD BUDGET</span><h2 id="budget-title">{outfit.budget === null ? 'Set a budget' : 'Change budget'}</h2></div><button type="button" onClick={() => setBudgetEditorId(null)} aria-label="Close budget">×</button></div>
            <p className="modal-note">Set the planned spending limit for “{outfit.name}”. This remains separate from its total and spent amounts.</p>
            <div className="two-col"><label>Budget amount<input autoFocus required min="0.01" step="0.01" inputMode="decimal" type="number" aria-invalid={Boolean(budgetError)} aria-describedby={budgetError ? 'budget-error' : 'budget-hint'} value={budgetDraft} onChange={(event) => { setBudgetError(''); setBudgetDraft(event.target.value); }} placeholder="250" />{budgetError ? <span id="budget-error" className="field-error" role="alert">{budgetError}</span> : <span id="budget-hint" className="form-hint">Enter an amount greater than zero.</span>}</label><label>Budget currency<select autoComplete="off" value={budgetCurrencyDraft} onChange={(event) => setBudgetCurrencyDraft(event.target.value)}>{currencyOptions.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label></div>
            <button className="submit-button" type="submit">Save budget</button>
            {outfit.budget !== null && <button className="manual-toggle" type="button" onClick={() => { updateOutfit(outfit.id, { budget: null, budgetCurrency: undefined }); setBudgetEditorId(null); }}>Remove budget</button>}
          </form>
          </div>
        </div>;
      })()}
      {deletionRequest && (() => {
        const deletingBoards=Boolean(deletionRequest.outfitId||deletionRequest.boardIds?.length);
        const targets=board.outfits.filter(o=>o.id===deletionRequest.outfitId||deletionRequest.boardIds?.includes(o.id));
        const itemCount=new Set([...deletionRequest.itemIds,...targets.flatMap(o=>o.itemIds)]).size+targets.reduce((n,o)=>n+(o.elements?.length??0),0);
        const confirm=()=>{
          if(neverAskBulkDelete) setUserSettings(settings=>({...settings,...(deletingBoards?{skipBoardDeleteConfirmation:true}:{skipBulkDeleteConfirmation:true})}));
          if(deletionRequest.boardIds) deleteBoardsAndSelectedProducts(deletionRequest);
          else performDeletion(deletionRequest.itemIds,deletionRequest.outfitId);
        };
        return <div className="modal-backdrop" role="presentation" onPointerDown={event=>{if(event.target===event.currentTarget)setDeletionRequest(null);}}>
          <section className="add-modal delete-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="delete-confirmation-title" aria-describedby="delete-confirmation-description" onMouseDown={event=>event.stopPropagation()}>
            <div className="modal-heading"><h2 id="delete-confirmation-title">{deletingBoards?(targets.length===1?'Are you sure you want to delete this board?':'Delete selected boards?'):'Delete selected items?'}</h2><button onClick={()=>setDeletionRequest(null)} aria-label="Cancel deletion">×</button></div>
            <p id="delete-confirmation-description">{deletingBoards?(targets.length===1?'Deleting this board will permanently delete all items inside it.':'Deleting these boards will permanently delete all items inside them.'):'This will remove the selected items. Their boards will remain.'}</p>
            {deletingBoards&&<p><strong>{targets.length===1?targets[0].name:`${targets.length} selected boards`}</strong> · {itemCount} {itemCount===1?'item':'items'}</p>}
            <label className="switch-row"><input type="checkbox" checked={neverAskBulkDelete} onChange={event=>setNeverAskBulkDelete(event.target.checked)} /> Don't show this again</label>
            <div className="delete-confirmation-actions"><button autoFocus onClick={()=>setDeletionRequest(null)}>Cancel</button><button className="confirm-delete" onClick={confirm}>{deletingBoards?'Delete board'+(targets.length===1?'':'s')+' and items':'Delete items'}</button></div>
          </section>
        </div>;
      })()}
      {externalLinkItemId && (() => {
        const item = board.items.find((candidate) => candidate.id === externalLinkItemId);
        const url = item ? productLink(item.sourceUrl) : '';
        if (!item || !url) return null;
        return <div className="modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setExternalLinkItemId(null); }}>
          <section className="add-modal" role="alertdialog" aria-modal="true" aria-labelledby="external-link-title">
            <div className="modal-heading"><div><span className="eyebrow">LEAVING CURA</span><h2 id="external-link-title">Open the product website?</h2></div><button type="button" onClick={() => setExternalLinkItemId(null)} aria-label="Cancel">×</button></div>
            <p className="modal-note">“{item.title}” will open on an external retailer website.</p>
            <label className="switch-row"><input type="checkbox" checked={neverAskExternalLink} onChange={(event) => setNeverAskExternalLink(event.target.checked)} /> Don’t ask again for any item</label>
            <div className="delete-confirmation-actions"><button type="button" onClick={() => setExternalLinkItemId(null)}>Cancel</button><button type="button" className="submit-button" onClick={() => {
              if (neverAskExternalLink) setUserSettings((settings) => ({ ...settings, skipExternalLinkConfirmation: true }));
              setExternalLinkItemId(null); openStore(url);
            }}>Open website</button></div>
          </section>
        </div>;
      })()}
      {imagePicker && <div className="modal-backdrop match-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setImagePicker(null); }}>
        <section className="match-picker" role="dialog" aria-modal="true" aria-label="Product image picker" tabIndex={-1}>
          <div className="modal-heading"><div><span className="eyebrow">PRODUCT GALLERY</span><h2>Choose the image.</h2></div><button onClick={() => setImagePicker(null)}>×</button></div>
          <p className="modal-note">{imagePicker.message}</p>
          {imagePicker.status === 'loading' && <div className="match-loading"><span>✦</span> Preparing selected sticker.</div>}
          {imagePicker.status !== 'loading' && <div className="image-choice-grid">{imagePicker.imageUrls.map((imageUrl, index) => <button className="image-choice" onClick={() => { updateItem(imagePicker.itemId, { imageUrl, isUserImage: true }); setImagePicker(null); }} key={imageUrl}><img src={`/api/image-proxy?url=${encodeURIComponent(imageUrl)}`} alt={`Product ${index + 1}`} /><span>Use image {index + 1}</span></button>)}</div>}
        </section>
      </div>}
      {imageIntentPicker && <div className="modal-backdrop match-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setImageIntentPicker(null); }}>
        <section className="match-picker image-intent-picker" role="dialog" aria-modal="true" aria-label="Choose clothing items to find" tabIndex={-1}>
          <div className="modal-heading"><div><span className="eyebrow">IMAGE SEARCH</span><h2>Which pieces should Cura find?</h2></div><button onClick={() => setImageIntentPicker(null)}>×</button></div>
          <img className="intent-preview" src={board.items.find((item) => item.id === imageIntentPicker.itemId)?.imageUrl} alt="Image you pasted" />
          <p className="modal-note">Select every item you want. Cura will zoom into each selected area and show its closest visual matches one at a time.</p>
          <div className="part-choice-grid">
            {clothingPartOptions.map((part) => <label key={part}><input type="checkbox" checked={imageIntentPicker.pieces.includes(part)} onChange={() => setImageIntentPicker((current) => current ? { ...current, pieces: current.pieces.includes(part) ? current.pieces.filter((piece) => piece !== part) : [...current.pieces, part] } : null)} />{part}</label>)}
          </div>
          <button className="submit-button image-search-submit" disabled={!imageIntentPicker.pieces.length} onClick={beginImageSearch}>Find {imageIntentPicker.pieces.length || ''} selected {imageIntentPicker.pieces.length === 1 ? 'piece' : 'pieces'}</button>
        </section>
      </div>}
      {pieceSearchReview && <div className="modal-backdrop match-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setPieceSearchReview(null); }}>
        <section className="match-picker" role="dialog" aria-modal="true" aria-label="Piece-by-piece product review" tabIndex={-1}>
          <div className="modal-heading"><div><span className="eyebrow">ITEM {pieceSearchReview.index + 1} OF {pieceSearchReview.pieces.length}{pieceSearchReview.matchKind === 'original' ? ' · POSSIBLE ORIGINALS' : pieceSearchReview.matchKind === 'alternatives' ? ' · SHOPPING ALTERNATIVES' : ''}</span><h2>{pieceSearchReview.adjustingCrop ? `Frame the ${pieceSearchReview.pieces[pieceSearchReview.index]}.` : pieceSearchReview.matchKind === 'original' ? `Is one of these the original ${pieceSearchReview.pieces[pieceSearchReview.index]}?` : pieceSearchReview.matchKind === 'alternatives' ? 'Original not found. Choose an alternative.' : `Finding this ${pieceSearchReview.pieces[pieceSearchReview.index]}…`}</h2></div><button onClick={() => setPieceSearchReview(null)}>×</button></div>
          {pieceSearchReview.adjustingCrop ? <div className="crop-editor">
            <p>Drag a tight box around only the {pieceSearchReview.pieces[pieceSearchReview.index].toLowerCase()}, like the selection box in Google Lens.</p>
            <div className="crop-editor-stage">
              <img src={pieceSearchReview.sourceImageUrl} alt="Original pasted image" />
              <div className="crop-draw-layer" onPointerDown={startCropDraw} onPointerMove={moveCropDraw} onPointerUp={endCropDraw} onPointerCancel={endCropDraw}>
                {pieceSearchReview.crop && <span className="crop-selection" style={{ left: `${pieceSearchReview.crop.x * 100}%`, top: `${pieceSearchReview.crop.y * 100}%`, width: `${pieceSearchReview.crop.width * 100}%`, height: `${pieceSearchReview.crop.height * 100}%` }} />}
              </div>
            </div>
            <button className="submit-button" onClick={searchAdjustedCrop}>Search this exact area</button>
          </div> : <>
            <p className="modal-note">{pieceSearchReview.message}</p>
            {pieceSearchReview.searchImageUrl && <div className="piece-search-crop"><span>Searching this area</span><img src={pieceSearchReview.searchImageUrl} alt={`Zoomed ${pieceSearchReview.pieces[pieceSearchReview.index]} search area`} /></div>}
            {pieceSearchReview.status === 'loading' && <div className="match-loading"><span>✦</span> Google Lens is checking options for this item.</div>}
            {pieceSearchReview.status === 'ready' && <div className="match-grid">{pieceSearchReview.matches.map((match) => <button key={match.link} className="match-option" onClick={() => choosePieceMatch(match)}>{match.thumbnail && <img src={match.thumbnail} alt="" />}<span><strong>{match.title}</strong><small>{match.source}</small><small className={`match-price ${match.priceStatus === 'checking' ? 'is-checking' : ''}`}>{visualMatchPrice(match, userSettings.preferredCurrency)}</small></span></button>)}</div>}
            {pieceSearchReview.status !== 'loading' && <div className="piece-review-fallback"><button onClick={openCropAdjustment}>Adjust search area</button><button onClick={() => choosePieceMatch(null)}>No match — add this {pieceSearchReview.pieces[pieceSearchReview.index]} anyway</button></div>}
          </>}
        </section>
      </div>}
      {matchPicker && <div className="modal-backdrop match-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) setMatchPicker(null); }}>
        <section className="match-picker" role="dialog" aria-modal="true" aria-label="Visual product matches" tabIndex={-1}>
          <div className="modal-heading"><div><span className="eyebrow">VISUAL MATCHES</span><h2>{matchPicker.status === 'loading' ? 'Finding the piece…' : 'Which one is it?'}</h2></div><button onClick={() => setMatchPicker(null)}>×</button></div>
          <p className="modal-note">{matchPicker.message}</p>
          {matchPicker.status === 'loading' && <div className="match-loading"><span>✦</span> Google Lens is checking similar products.</div>}
          {matchPicker.status === 'ready' && <div className="match-grid">{matchPicker.matches.map((match) => <button key={match.link} className="match-option" onClick={() => chooseVisualMatch(matchPicker.itemId, match)}>{match.thumbnail && <img src={match.thumbnail} alt="" />}<span><strong>{match.title}</strong><small>{[match.source, priceBand(Number.parseFloat(match.price.replace(/[^0-9.]/g, '')) || null, userSettings.preferredCurrency, userSettings.preferredCurrency)].filter(Boolean).join(' · ')}</small></span></button>)}</div>}
          {matchPicker.status === 'error' && <div className="match-error"><p>{matchPicker.message}</p><button onClick={() => setMatchPicker(null)}>Keep this sticker</button></div>}
        </section>
      </div>}
    </main>
  );
};
