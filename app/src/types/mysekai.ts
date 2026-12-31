export type ServerRegion = 'cn' | 'jp';

export type HarvestSiteId = 5 | 6 | 7 | 8;

export interface HarvestFixtureNode {
  mysekaiSiteHarvestFixtureId?: number;
  mysekaiFixtureId?: number;
  positionX: number;
  positionZ: number;
  userMysekaiSiteHarvestFixtureStatus?: string;
}

export interface HarvestDropNode {
  resourceType?: string;
  resourceId: number;
  quantity?: number;
  positionX: number;
  positionZ: number;
}

export interface HarvestMapSite {
  mysekaiSiteId: number;
  userMysekaiSiteHarvestFixtures?: HarvestFixtureNode[];
  userMysekaiSiteHarvestResourceDrops?: HarvestDropNode[];
}

export interface MasterMaterial {
  nameJp?: string;
  id: number;
  name: string;
  mysekaiMaterialType?: string;
  mysekaiMaterialRarityType?: string;
  mysekaiSiteIds?: number[];
  iconAssetbundleName?: string;
  resourceType?: string;
}

export interface MasterHarvestFixture {
  id: number;
  mysekaiSiteHarvestFixtureType?: string;
}

export interface MasterSiteLevel {
  id: number;
  mysekaiSiteId: number;
}

export interface MasterSiteLayout {
  mysekaiSiteLevelId: number;
  mysekaiLayoutType?: string;
  width: number;
  depth: number;
}

export interface MasterBlueprintMaterialCost {
  id: number;
  mysekaiBlueprintId: number;
  mysekaiMaterialId: number;
  seq?: number;
  quantity: number;
}

export interface MasterGate {
  mysekaiGateType?: string;
  nameJp?: string;
  id: number;
  unit: string;
  name: string;
  assetbundleName?: string;
}

export interface MasterGateLevel {
  id: number;
  mysekaiGateId: number;
  level: number;
  mysekaiGateMaterialGroupId: number;
  mysekaiGateCharacterVisitCountRateId?: number;
  powerBonusRate?: number;
}

export interface MasterGateMaterialGroup {
  id: number;
  groupId: number;
  mysekaiMaterialId: number;
  quantity: number;
}

export interface MasterVersions {
  app_version?: string;
  app_hash?: string;
  data_version?: string;
  asset_version?: string;
  cdnVersion?: number;
}

export interface MasterData {
  mysekaiSites?: { id: number; mysekaiSiteCategory: string }[];
  mysekaiSiteLevels?: MasterSiteLevel[];
  mysekaiSiteLayouts?: MasterSiteLayout[];
  mysekaiSiteHarvestFixtures?: MasterHarvestFixture[];
  mysekaiMaterials?: MasterMaterial[];
  mysekaiBlueprintMysekaiMaterialCosts?: MasterBlueprintMaterialCost[];
  mysekaiGates?: MasterGate[];
  mysekaiGateLevels?: MasterGateLevel[];
  mysekaiGateMaterialGroups?: MasterGateMaterialGroup[];
}

export interface CatalogBlueprint {
  fixtureNameJp?: string;
  id: number;
  craftTargetId?: number;
  isEnableSketch?: boolean;
  isObtainedByConvert?: boolean;
  fixtureId: number;
  fixtureName: string;
}

export interface CatalogFixture {
  nameJp?: string;
  id: number;
  mysekaiFixtureType?: string;
  name: string;
  mysekaiFixtureMainGenreId?: number;
  mysekaiFixtureSubGenreId?: number;
  mysekaiSettableLayoutType?: string;
  assetbundleName?: string;
}

export interface CatalogTalkGroup {
  id: number;
  hasHiddenTalks?: boolean;
  fixtureIds?: number[];
  talkIds?: number[];
  characterUnitIds?: number[];
}

export interface CatalogCharacterUnit {
  id: number;
  gameCharacterId: number;
  unit: string;
  colorCode: string;
}

export interface CatalogCharacter {
  id: number;
  name: string;
  nameJp?: string;
  unitVariants?: CatalogCharacterUnit[];
}

export interface CatalogGenre {
  nameJp?: string;
  id: number;
  name: string;
}

export interface CatalogData {
  schemaVersion?: number;
  lang?: string;
  blueprints: CatalogBlueprint[];
  fixtures: CatalogFixture[];
  talkGroups: CatalogTalkGroup[];
  characters: CatalogCharacter[];
  characterUnits: CatalogCharacterUnit[];
  genres?: {
    main?: CatalogGenre[];
    sub?: CatalogGenre[];
  };
  unitNames?: Record<string, string>;
}

export interface UserBlueprint {
  mysekaiBlueprintId?: number;
  id?: number;
  obtainedAt?: number;
}

export interface UserFixture {
  mysekaiFixtureId?: number;
  id?: number;
  textureId?: number;
  quantity?: number;
  lastObtainedAt?: number;
}

export interface PlacedFixtureEntry {
  mysekaiFixtureId?: number;
  position?: { x: number; y: number; z: number };
}

export interface HousingLayoutLayer {
  mysekaiLayoutType?: string;
  mysekaiFixtures?: PlacedFixtureEntry[];
}

export interface SiteHousingLayout {
  mysekaiSiteId?: number;
  mysekaiSiteHousingLayouts?: HousingLayoutLayer[];
}

export type RawCharacterTalk =
  | [number, boolean]
  | {
      mysekaiCharacterTalkId?: number;
      id?: number;
      isRead?: boolean;
      isDisplayed?: boolean;
    };

export interface UserMysekaiMaterial {
  mysekaiMaterialId?: number;
  id?: number;
  quantity?: number;
  lastObtainedAt?: number;
}

export interface UserMysekaiGate {
  mysekaiGateId: number;
  mysekaiGateSkinId?: number;
  mysekaiGateLevel: number;
  visitCount?: number;
  lastRefreshedAt?: number;
  isSettingAtHomeSite?: boolean;
}

export interface UserMysekaiGateCharacter {
  mysekaiGateId: number;
  mysekaiGameCharacterUnitGroupId: number;
  isReservation?: boolean;
  visitCount?: number;
}

export interface UserMysekaiGateCharacterVisit {
  userMysekaiGate?: UserMysekaiGate;
  userMysekaiGateCharacters?: UserMysekaiGateCharacter[];
  mysekaiCharacterTalkWithReadHistories?: Array<{
    mysekaiCharacterTalkId: number;
    isRead?: boolean;
  }>;
}

export interface MySekaiResources {
  userMysekaiHarvestMaps?: HarvestMapSite[];
  userMysekaiBlueprints?: UserBlueprint[];
  userMysekaiFixtures?: UserFixture[];
  userMysekaiSiteHousingLayouts?: SiteHousingLayout[];
  userMysekaiCharacterTalks?: RawCharacterTalk[];
  userMysekaiMaterials?: UserMysekaiMaterial[];
  userMysekaiGates?: UserMysekaiGate[];
  userMysekaiGateCharacters?: UserMysekaiGateCharacter[];
  userMysekaiGateCharacterVisit?: UserMysekaiGateCharacterVisit;
  [key: string]: unknown;
}

export interface MySekaiState {
  updatedAt?: string;
  source?: string;
  updatedResources?: MySekaiResources;
  userMysekaiGateCharacterVisit?: UserMysekaiGateCharacterVisit;
  visitUpdatedAt?: string;
  [key: string]: unknown;
}

export type HarukiUploadStatus = 'uploaded' | 'accepted' | 'skipped' | 'error';

export interface HarukiUploadResult {
  status: HarukiUploadStatus;
  message: string;
  uid?: string;
  bytes?: number;
  sha256?: string;
  chunks?: number;
  uploadedAt?: string;
}

export interface AppConfig {
  serverUrl: string;
  username: string;
  password: string;
  archiveSuite: boolean;
  updateManifestUrl: string;
  harukiUid: string;
  harukiAutoUpload: boolean;
  harukiUploadCode: string;
  jpHarukiUid?: string;
  jpHarukiAutoUpload?: boolean;
  jpHarukiUploadCode?: string;
}

export interface SyncResult {
  ok: boolean;
  state?: MySekaiState;
  metaText?: string;
  suitePath?: string;
  suiteWarning?: string;
  harukiUpload?: HarukiUploadResult;
  error?: string;
}

export interface UpdateManifest {
  webVersion: string;
  webBundleUrl: string;
  webSha256: string;
  webSize?: number;
  includesBg?: boolean;
  changelog?: string[];
  releasedAt?: string;
  shells?: {
    win?: {
      version: string;
      url: string;
      sha256: string;
      size?: number;
    };
    android?: {
      version: string;
      url: string;
      sha256: string;
      size?: number;
    };
  };
}

export interface AppRuntimeInfo {
  capabilities?: { jpSync?: boolean; jpHarukiUpload?: boolean };
  platform: 'electron' | 'capacitor' | 'web';
  shellVersion: string;
  webVersion: string;
  otaActive: boolean;
  otaVersion?: string;
  archiveDir?: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  manifest?: UpdateManifest;
  hasWebUpdate?: boolean;
  hasShellUpdate?: boolean;
  error?: string;
}
