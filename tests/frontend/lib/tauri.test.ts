import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkForUpdates, compareVersions, isValidVersion, resolveMarkdownImagePath, resolveMarkdownLinkTarget } from "../../../src/lib/tauri";

async function installAvailable() {
  const result = await checkForUpdates();
  if (result.status !== "available") throw new Error("expected an available update");
  await result.download();
  await result.install();
  return result.restart();
}

const { checkMock, relaunchMock, getVersionMock, invokeMock } = vi.hoisted(() => ({
  checkMock: vi.fn(),
  relaunchMock: vi.fn(),
  getVersionMock: vi.fn(() => Promise.resolve("1.2.4")),
  invokeMock: vi.fn()
}));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: getVersionMock }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: checkMock }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: relaunchMock }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

describe("updater version safety", () => {
  beforeEach(() => {
    checkMock.mockReset();
    relaunchMock.mockReset();
    getVersionMock.mockReset();
    getVersionMock.mockResolvedValue("1.2.4");
  });

  it("uses the native application version for update comparisons", async () => {
    checkMock.mockResolvedValue({ version: "1.2.4", download: vi.fn(), install: vi.fn() });
    await expect(checkForUpdates()).resolves.toEqual({ status: "current", currentVersion: "1.2.4" });
    expect(getVersionMock).toHaveBeenCalledOnce();
  });

  it("fails safely when the native application version is malformed", async () => {
    getVersionMock.mockResolvedValue("1.2");
    checkMock.mockResolvedValue(null);
    await expect(checkForUpdates()).rejects.toThrow(/installed application reports an invalid version/i);
  });

  it.each([["1.2.4", "1.2.4", 0], ["1.2.3", "1.2.4", -1], ["1.2.5", "1.2.4", 1]])(
    "compares %s against %s", (left, right, expected) => expect(compareVersions(left, right)).toBe(expected)
  );

  it("rejects malformed versions", () => {
    expect(isValidVersion("1.2")).toBe(false);
    expect(isValidVersion("1.2.4-01")).toBe(false);
    expect(isValidVersion("1.2.4+build.7")).toBe(true);
    expect(() => compareVersions("bad", "1.2.4")).toThrow(/invalid semantic versions/i);
    expect(compareVersions("1.2.4+build.1", "1.2.4+build.2")).toBe(0);
    expect(compareVersions("1.2.4-alpha.2", "1.2.4-alpha.10")).toBe(-1);
  });

  it.each([null, { version: "1.2.4", download: vi.fn(), install: vi.fn() }])("does not install equal remote versions", async (remote) => {
    checkMock.mockResolvedValue(remote);
    expect(await checkForUpdates()).toEqual({ status: "current", currentVersion: "1.2.4" });
    expect(relaunchMock).not.toHaveBeenCalled();
    if (remote) expect(remote.install).not.toHaveBeenCalled();
  });

  it("does not install an older remote version", async () => {
    const [download, install] = [vi.fn(), vi.fn()];
    checkMock.mockResolvedValue({ version: "1.2.3", download, install });
    expect(await checkForUpdates()).toEqual({ status: "current", currentVersion: "1.2.4" });
    expect(install).not.toHaveBeenCalled();
  });

  it("installs and relaunches a newer version only when asked", async () => {
    const [download, install] = [vi.fn(async () => {}), vi.fn(async () => {})];
    checkMock.mockResolvedValue({ version: "1.2.5", download, install });
    const result = await checkForUpdates();
    expect(result).toMatchObject({ status: "available", version: "1.2.5" });
    expect(install).not.toHaveBeenCalled();
    expect(relaunchMock).not.toHaveBeenCalled();

    await installAvailable();
    expect(download).toHaveBeenCalledOnce();
    expect(install).toHaveBeenCalledOnce();
    expect(relaunchMock).toHaveBeenCalledOnce();
  });

  it("continues a paused update without repeating finished steps", async () => {
    const download = vi.fn(async () => {});
    const install = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValue(undefined);
    checkMock.mockResolvedValue({ version: "1.2.5", download, install });
    const result = await checkForUpdates();
    if (result.status !== "available") throw new Error("expected an update");
    await result.download();
    await expect(result.install()).rejects.toThrow("busy");
    await result.download();
    await result.install();
    expect(download).toHaveBeenCalledOnce();
    expect(install).toHaveBeenCalledTimes(2);
  });

  it("fails safely for malformed metadata", async () => {
    checkMock.mockResolvedValue({ version: "not-semver", download: vi.fn(), install: vi.fn() });
    await expect(checkForUpdates()).rejects.toThrow(/invalid version/i);
    expect(relaunchMock).not.toHaveBeenCalled();
  });

  it("reports install failure and does not relaunch", async () => {
    const download = vi.fn(async () => {});
    const install = vi.fn(async () => { throw new Error("disk full"); });
    checkMock.mockResolvedValue({ version: "1.2.5", download, install });
    await expect(installAvailable()).rejects.toThrow("Could not install mdview 1.2.5: disk full");
    expect(relaunchMock).not.toHaveBeenCalled();
  });

  it("reports update-check failure without claiming the app is current", async () => {
    checkMock.mockRejectedValue(new Error("signature metadata unavailable"));
    await expect(checkForUpdates()).rejects.toThrow("Could not check for updates: signature metadata unavailable");
    expect(relaunchMock).not.toHaveBeenCalled();
  });

  it("reports relaunch failure after a successful install", async () => {
    const [download, install] = [vi.fn(async () => {}), vi.fn(async () => {})];
    checkMock.mockResolvedValue({ version: "1.2.5", download, install });
    relaunchMock.mockRejectedValue(new Error("restart denied"));
    await expect(installAvailable()).rejects.toThrow("Update 1.2.5 installed, but mdview could not restart: restart denied");
    expect(install).toHaveBeenCalledOnce();
  });
});

describe("local resource bridge", () => {
  beforeEach(() => invokeMock.mockReset());

  it("passes document-relative Markdown paths to the Rust authorization commands", async () => {
    invokeMock.mockResolvedValue("/docs/guide.md");
    await expect(resolveMarkdownLinkTarget("/docs/readme.md", "../guide.md")).resolves.toBe("/docs/guide.md");
    expect(invokeMock).toHaveBeenCalledWith("resolve_markdown_link_target", {
      markdownPath: "/docs/readme.md",
      relativePath: "../guide.md"
    });

    invokeMock.mockResolvedValue("/assets/image.png");
    await expect(resolveMarkdownImagePath("/docs/readme.md", "../assets/image.png")).resolves.toBe("/assets/image.png");
    expect(invokeMock).toHaveBeenLastCalledWith("allow_markdown_image", {
      markdownPath: "/docs/readme.md",
      imagePath: "../assets/image.png"
    });
  });
});
