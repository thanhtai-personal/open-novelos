import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./WorkspaceShell.tsx", import.meta.url), "utf8");
const localProjectShell = await readFile(new URL("./StudioShell.tsx", import.meta.url), "utf8");
const cloudProjectShell = await readFile(new URL("../../../cloud-workspace/presentation/components/CloudStudioShell.tsx", import.meta.url), "utf8");
const globalStyles = await readFile(new URL("../../../../styles.css", import.meta.url), "utf8");
const workspaceNavigation = await readFile(new URL("./WorkspaceNavigationTree.tsx", import.meta.url), "utf8");
const projectNavigation = await readFile(new URL("./shell/StudioNavigation.tsx", import.meta.url), "utf8");
const projectTopBar = await readFile(new URL("./shell/StudioTopBar.tsx", import.meta.url), "utf8");
const projectSidebar = await readFile(new URL("./shell/StudioSidebar.tsx", import.meta.url), "utf8");
const disclosure = await readFile(new URL("./NavigationDisclosure.tsx", import.meta.url), "utf8");
const rootRoute = await readFile(new URL("../../../../routes/__root.tsx", import.meta.url), "utf8");
const rootApplication = await readFile(new URL("../../../auth/presentation/components/RootApplication.tsx", import.meta.url), "utf8");
const guidePage = await readFile(new URL("../pages/StoryWorkflowGuidePage.tsx", import.meta.url), "utf8");

test("workspace uses one persistent hierarchical navigation tree", () => {
  assert.equal(rootApplication.includes("<WorkspaceShellHost pathname={pathname}>"), true);
  assert.equal(source.includes("WorkspaceShellHostContext"), true);
  assert.equal(source.includes("<WorkspaceShellFrame {...config}>{children}</WorkspaceShellFrame>"), true);
  assert.equal(source.includes("<WorkspaceNavigationTree active={active} isAdmin={isAdmin}"), true);
  assert.equal(source.includes("DesktopNavItem"), false);
  assert.equal(source.includes("OverflowNavigationMenu"), false);
  assert.equal(source.includes("MobileWorkspaceNavigation"), false);
  assert.equal(workspaceNavigation.includes("href=\"/projects\""), true);
  assert.equal(workspaceNavigation.includes("href=\"/ideas\""), true);
  assert.equal(workspaceNavigation.includes("href=\"/workspace-sync\""), true);
});

test("all authenticated shells share the Stitch Quiet Editorial system without touching landing", () => {
  assert.equal(source.includes("quiet-editorial-system xianxia-shell immortal-app-shell"), true);
  assert.equal(localProjectShell.includes("quiet-editorial-system xianxia-project-shell xianxia-shell"), true);
  assert.equal(cloudProjectShell.includes("quiet-editorial-system xianxia-project-shell xianxia-shell"), true);
  assert.equal(globalStyles.includes(".quiet-editorial-system::before"), true);
  assert.equal(globalStyles.includes("html[data-theme=\"light\"] .quiet-editorial-system"), true);
});

test("workflow help remains inside the persistent workspace shell", () => {
  assert.equal(guidePage.includes('<WorkspaceShell\n      active="guide"'), true);
  assert.equal(workspaceNavigation.includes('active={active === "guide"}'), true);
});

test("mobile workspace drawer keeps viewport positioning inside the shell stacking context", () => {
  assert.equal(source.includes('h-[100dvh] w-screen max-w-[100vw] overflow-hidden lg:hidden'), true);
  assert.equal(source.includes('inert={!navigation.presence.visible}'), true);
  assert.equal(source.includes('ref={dialogRef}'), true);
});

test("workspace chrome stays above content so navigation remains clickable", () => {
  assert.equal(source.includes("!z-50 hidden w-64"), true);
  assert.equal(source.includes("!z-40 h-16"), true);
  assert.equal(source.includes("relative z-0 min-w-0"), true);
});

test("hierarchical menus share animated accessible disclosure behavior", () => {
  assert.equal(workspaceNavigation.includes("<NavigationDisclosure"), true);
  assert.equal(projectNavigation.includes("<NavigationDisclosure"), true);
  assert.equal(workspaceNavigation.includes("<details"), false);
  assert.equal(projectNavigation.includes("<details"), false);
  assert.equal(disclosure.includes("aria-expanded={open}"), true);
  assert.equal(disclosure.includes("inert={!presence.visible}"), true);
  assert.equal(disclosure.includes("transition-[grid-template-rows,opacity]"), true);
  assert.equal(disclosure.includes("motion-reduce:transition-none"), true);
});

test("Stitch navigation chrome uses Material Symbols instead of Lucide SVGs", () => {
  assert.equal(rootRoute.includes("Material+Symbols+Outlined"), true);
  assert.equal(workspaceNavigation.includes("StitchIcon"), true);
  assert.equal(projectNavigation.includes("StitchIcon"), true);
  assert.equal(projectTopBar.includes("StitchIcon"), true);
  assert.equal(projectSidebar.includes("StitchIcon"), true);
  assert.equal(workspaceNavigation.includes("lucide-react"), false);
  assert.equal(projectNavigation.includes("lucide-react"), false);
  assert.equal(projectTopBar.includes("lucide-react"), false);
  assert.equal(projectSidebar.includes("lucide-react"), false);
});

test("project navigation groups author goals in one hierarchy", () => {
  assert.equal(projectNavigation.includes('labelVi: "Viết chương"'), true);
  assert.equal(projectNavigation.includes('labelVi: "Dàn ý"'), true);
  assert.equal(projectNavigation.includes('labelVi: "Thư viện"'), true);
  assert.equal(projectNavigation.includes('labelVi: "Công cụ nâng cao"'), true);
  assert.equal(projectNavigation.includes("StudioMobileNavigation"), false);
  assert.equal(projectNavigation.includes("GlobalStudioNavigation"), false);
});

test("project settings expose AI configuration without project GPT/plugin config", () => {
  assert.equal(projectNavigation.includes("labelVi: \"Cấu hình AI\""), true);
  assert.equal(projectNavigation.includes("labelVi: \"GPTs & Plugin\""), false);
});

test("administration gets one canonical overview entry and preserves deep links", () => {
  assert.equal(workspaceNavigation.includes('href="/admin"'), true);
  assert.equal(workspaceNavigation.includes('active={active === "admin-overview"}'), true);
  assert.equal(workspaceNavigation.includes('href="/admin/projects"'), true);
  assert.equal(workspaceNavigation.includes('href="/admin/skills"'), true);
  assert.equal(source.includes('if (pathname === "/admin"'), true);
});
