<script lang="ts">
  /**
   * Show defaults: property values the show sets every time it connects to
   * OpenSpace (page load, reconnect, OpenSpace restart). `*` in a property
   * path reaches every match, e.g. all constellation art at once.
   */
  import { show } from '../app/show.svelte';
  import { connection } from '../openspace/connection.svelte';
  import { discovery } from '../openspace/discovery.svelte';
  import { formatDefaultValue, parseDefaultValue } from '../core/types';

  let newUri = $state('');
  let newValue = $state('');
  let error = $state('');
  let applying = $state(false);

  /** How many properties in the scene a path reaches (`*` = any run of characters), or null before discovery. */
  function matchCount(uri: string): number | null {
    if (discovery.propertiesState !== 'ready') return null;
    if (!uri.includes('*')) return discovery.properties.some((p) => p.uri === uri) ? 1 : 0;
    const re = new RegExp(`^${uri.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    return discovery.properties.filter((p) => re.test(p.uri)).length;
  }

  function add() {
    const uri = newUri.trim();
    const value = parseDefaultValue(newValue);
    if (!uri) error = 'Enter a property path.';
    else if (value === null) error = 'Enter a value: a number, true/false, numbers separated by commas, or text.';
    else {
      show.addDefault({ uri, value });
      newUri = '';
      newValue = '';
      error = '';
    }
  }

  function setValue(i: number, uri: string, text: string) {
    const value = parseDefaultValue(text);
    if (value !== null) show.updateDefault(i, { uri, value });
  }

  async function applyNow() {
    applying = true;
    await show.applyDefaults();
    applying = false;
  }
</script>

<div class="defaults">
  <p class="muted small">
    Set every time the page connects to OpenSpace. Use <span class="readout">*</span> to reach many properties at once.
  </p>

  {#if show.file.defaults.length}
    <ul class="rows">
      {#each show.file.defaults as d, i (i + d.uri)}
        {@const n = matchCount(d.uri)}
        <li class="row">
          <input
            class="uri readout"
            value={d.uri}
            aria-label="Property path"
            onchange={(e) => {
              const uri = e.currentTarget.value.trim();
              if (uri) show.updateDefault(i, { uri, value: d.value });
            }}
          />
          <span class="eq muted">=</span>
          <input
            class="value readout"
            value={formatDefaultValue(d.value)}
            aria-label="Value"
            onchange={(e) => setValue(i, d.uri, e.currentTarget.value)}
          />
          {#if n === 0}
            <span class="small warn-text">NOT IN THIS SCENE</span>
          {:else if n !== null}
            <span class="small muted">{n} PROPERT{n === 1 ? 'Y' : 'IES'}</span>
          {/if}
          <button type="button" class="link" aria-label="Remove {d.uri}" onclick={() => show.removeDefault(i)}>✕</button>
        </li>
      {/each}
    </ul>
  {/if}

  <form
    class="row add"
    onsubmit={(e) => {
      e.preventDefault();
      add();
    }}
  >
    <input class="uri readout" placeholder="Scene.ImageConstellation-*.Renderable.Opacity" bind:value={newUri} aria-label="New property path" />
    <span class="eq muted">=</span>
    <input class="value readout" placeholder="1" bind:value={newValue} aria-label="New value" />
    <button type="submit">ADD</button>
  </form>
  {#if error}<p class="small warn-text">{error}</p>{/if}

  <div class="tools">
    <button
      type="button"
      onclick={applyNow}
      disabled={!connection.api || applying || show.file.defaults.length === 0}
      title="Set them in OpenSpace now, without reconnecting"
    >
      APPLY NOW
    </button>
    {#if !connection.api}<span class="small muted">Applied when OpenSpace connects.</span>{/if}
  </div>
</div>

<style>
  .defaults {
    display: grid;
    gap: var(--space-2);
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-1);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .uri {
    flex: 1 1 24em;
    min-width: 0;
  }
  .value {
    flex: 0 1 10em;
    min-width: 6em;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
</style>
