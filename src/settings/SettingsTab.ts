/* The settings tab (1.3.0, on the ICOR kit's searchableSettings since
 * 1.3.1): the ICOR kit's settings page, and Obsidian's settings search kept.
 *
 * Obsidian 1.13 and newer draw a tab from `getSettingDefinitions()` and index
 * those definitions for its search; `display()` is not called while they are
 * there. The kit's searchableSettings hands Obsidian two things: first one
 * item that draws the kit's page (page.ts) into the tab, then every setting
 * as an ordinary definition under the same name and subline the page shows,
 * with its control where Obsidian has one (definitions.ts, searchRows). In
 * the tab the kit's settings.css hides Obsidian's own rows, so the member
 * sees the kit's page; in the search results they are Obsidian's own rows.
 * On the phone the floating window rows are left out, because the window
 * does not exist there. */
import { FuzzySuggestModal, Menu, Modal, Platform, PluginSettingTab, Setting, setIcon, setTooltip } from 'obsidian';
import type { App } from 'obsidian';
import type ScratchpadPlugin from '../main';
import { searchableSettings, useObsidian } from '../icor-kit';
import type { KitObsidian } from '../icor-kit';
import { PLUGIN_ID } from '../constants';
import { PAGE, searchRows } from './definitions';
import { drawSettingsPage } from './page';
import { normaliseSettings } from './model';
import type { ScratchpadSettings } from './model';

type Definitions = ReturnType<PluginSettingTab['getSettingDefinitions']>;

/* Obsidian's FuzzySuggestModal is abstract in its types; the kit sets the
   three methods it needs on the instance. */
useObsidian({ Setting, Modal, setIcon, setTooltip, Menu, Platform, FuzzySuggestModal: FuzzySuggestModal as unknown as KitObsidian['FuzzySuggestModal'] });

export class ScratchpadSettingsTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ScratchpadPlugin) {
    super(app, plugin);
  }

  /* Obsidian 1.13 and newer: the page, and every setting beside it. */
  override getSettingDefinitions(): Definitions {
    const rows = searchRows({
      desktop: Platform.isDesktopApp,
      windowOn: () => Platform.isDesktopApp && this.plugin.settings.floatingWindow,
      canHoldShortcut: this.plugin.hasRemote(),
    });
    return searchableSettings(this, { name: PAGE.title, draw: (el: HTMLElement) => this.drawPage(el), rows }) as Definitions;
  }

  /* The page, into the tab (never emptying it: Obsidian's rows for the search
     are there too). */
  drawPage(el: HTMLElement): void {
    drawSettingsPage(el, {
      pluginId: PLUGIN_ID,
      version: this.plugin.manifest.version,
      settings: this.plugin.settings,
      mac: Platform.isMacOS,
      desktop: Platform.isDesktopApp,
      canHoldShortcut: this.plugin.hasRemote(),
      set: (key, value) => this.setControlValue(key, value),
      useShortcut: (acc) => this.plugin.useShortcut(acc),
      tryCapture: () => this.plugin.openCaptureBox(),
      redraw: () => this.update(),
    });
  }

  override getControlValue(key: string): unknown {
    return this.plugin.settings[key as keyof ScratchpadSettings];
  }

  override async setControlValue(key: string, value: unknown): Promise<void> {
    this.plugin.settings = normaliseSettings({ ...this.plugin.settings, [key]: value });
    await this.plugin.saveSettings();
    this.plugin.applySettings();
    if (key === 'alwaysOnTop') this.plugin.applyAlwaysOnTop();
    if (key === 'floatingWindow' && !this.plugin.settings.floatingWindow) this.plugin.releaseWindow();
  }
}
