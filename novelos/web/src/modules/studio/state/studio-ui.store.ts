import { makeAutoObservable } from "mobx";

const SIDEBAR_STORAGE = "novelos:sidebar-collapsed:v2";

function readSidebarCollapsed() {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(SIDEBAR_STORAGE) === "1";
  } catch {
    return false;
  }
}

export class StudioUiStore {
  readonly projectId: string;
  sidebarCollapsed: boolean;
  mobileNavigationOpen = false;
  utilityDrawerOpen = false;
  syncDrawerOpen = false;

  constructor(projectId: string) {
    this.projectId = projectId;
    this.sidebarCollapsed = false;
    makeAutoObservable(this, { projectId: false }, { autoBind: true });
  }

  restorePersistedState() {
    this.sidebarCollapsed = readSidebarCollapsed();
  }

  setSidebarCollapsed(value: boolean) {
    this.sidebarCollapsed = value;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE, value ? "1" : "0");
      } catch {
        // The in-memory UI remains usable when browser storage is blocked.
      }
    }
  }

  toggleSidebar() {
    this.setSidebarCollapsed(!this.sidebarCollapsed);
  }

  setMobileNavigationOpen(value: boolean) {
    this.mobileNavigationOpen = value;
  }

  setUtilityDrawerOpen(value: boolean) {
    this.utilityDrawerOpen = value;
  }

  setSyncDrawerOpen(value: boolean) {
    this.syncDrawerOpen = value;
  }
}
