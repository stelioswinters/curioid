import type { DownloadsBridge, DownloadsEntry } from '../lib/storage/downloads-bridge.ts';

export interface Doors98DownloadsRoom {
  open(): Promise<void>;
  dispose(): void;
}

type Tone = 'normal' | 'good' | 'bad';

export function createDoors98DownloadsRoom(
  root: HTMLElement,
  bridge: DownloadsBridge,
  importFiles: (files: readonly File[]) => Promise<void>,
): Doors98DownloadsRoom {
  const panel = root.querySelector<HTMLElement>('[data-doors98-downloads-panel]');
  const status = root.querySelector<HTMLElement>('[data-downloads-status]');
  const connect = root.querySelector<HTMLButtonElement>('[data-downloads-connect]');
  const reconnect = root.querySelector<HTMLButtonElement>('[data-downloads-reconnect]');
  const refresh = root.querySelector<HTMLButtonElement>('[data-downloads-refresh]');
  const up = root.querySelector<HTMLButtonElement>('[data-downloads-up]');
  const disconnect = root.querySelector<HTMLButtonElement>('[data-downloads-disconnect]');
  const choose = root.querySelector<HTMLButtonElement>('[data-downloads-choose]');
  const fileInput = root.querySelector<HTMLInputElement>('[data-downloads-file-input]');
  const pathLabel = root.querySelector<HTMLElement>('[data-downloads-path]');
  const search = root.querySelector<HTMLInputElement>('[data-downloads-search]');
  const list = root.querySelector<HTMLElement>('[data-downloads-list]');
  const preview = root.querySelector<HTMLElement>('[data-downloads-preview]');
  const dropzone = root.querySelector<HTMLElement>('[data-downloads-dropzone]');

  if (!panel || !status || !connect || !reconnect || !refresh || !up || !disconnect ||
      !choose || !fileInput || !pathLabel || !search || !list || !preview || !dropzone) {
    throw new Error('Doors98 Downloads Room is missing a required control.');
  }

  let currentPath: string[] = [];
  let rows: DownloadsEntry[] = [];
  let selectedName = '';
  let selectedRow: DownloadsEntry | null = null;
  let selectedFile: File | null = null;
  let previewUrl = '';
  let busy = false;
  let connected = false;
  let disposed = false;

  const setStatus = (message: string, tone: Tone = 'normal') => {
    status.textContent = message;
    status.dataset.tone = tone;
  };
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KiB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MiB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GiB';
  };
  const extensionKind = (name: string): 'text' | 'image' | 'audio' | 'video' | 'pdf' | 'binary' => {
    const extension = name.split('.').pop()?.toLowerCase() || '';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'].includes(extension)) return 'image';
    if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'].includes(extension)) return 'audio';
    if (['mp4', 'webm', 'mov', 'mkv'].includes(extension)) return 'video';
    if (extension === 'pdf') return 'pdf';
    if (['txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'log', 'ini', 'yaml', 'yml', 'tsv', 'svg'].includes(extension)) return 'text';
    return 'binary';
  };
  const revokePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    selectedFile = null;
    preview.replaceChildren();
  };
  const updateControls = () => {
    connect.disabled = busy || connected || !bridge.supported();
    reconnect.disabled = busy || !reconnect.dataset.available;
    refresh.disabled = busy || !connected;
    up.disabled = busy || !connected || currentPath.length === 0;
    disconnect.disabled = busy || !connected;
    choose.disabled = busy;
    fileInput.disabled = busy;
    dropzone.setAttribute('aria-busy', String(busy));
    dropzone.classList.toggle('is-busy', busy);
  };
  const setBusy = (value: boolean) => {
    busy = value;
    updateControls();
  };
  const renderRows = () => {
    list.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase();
    const visible = rows.filter(row => !query || row.name.toLocaleLowerCase().includes(query));
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'd98-downloads-empty';
      empty.textContent = connected ? 'This folder is empty or no files match your search.' : 'Connect your Downloads folder, or choose files to import them into Key Ring.';
      list.append(empty);
    }
    for (const row of visible) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-downloads-row';
      button.dataset.downloadsItem = row.name;
      button.dataset.downloadsKind = row.kind;
      button.setAttribute('aria-current', String(row.name === selectedName && row.kind === 'file'));
      const icon = document.createElement('span');
      icon.className = 'd98-downloads-row-icon';
      icon.textContent = row.kind === 'directory' ? '▰' : '▤';
      const copy = document.createElement('span');
      copy.className = 'd98-downloads-row-copy';
      const name = document.createElement('strong');
      name.textContent = row.name;
      const meta = document.createElement('small');
      meta.textContent = row.kind === 'directory' ? 'FOLDER' : (row.unavailable ? 'FILE UNAVAILABLE' : formatBytes(row.size) + ' · ' + (row.type || 'FILE'));
      copy.append(name, meta);
      const arrow = document.createElement('span');
      arrow.className = 'd98-downloads-row-arrow';
      arrow.textContent = row.kind === 'directory' ? '›' : '↗';
      button.append(icon, copy, arrow);
      list.append(button);
    }
    if (rows.length >= 800) {
      const capped = document.createElement('p');
      capped.className = 'd98-downloads-note';
      capped.textContent = 'Showing the first 800 visible entries. Use search to narrow this folder.';
      list.append(capped);
    }
  };
  const showEmptyPreview = () => {
    revokePreview();
    const heading = document.createElement('strong');
    heading.textContent = 'Select a file';
    const note = document.createElement('p');
    note.textContent = 'Preview a file, copy it into Key Ring, or save an edited text copy without replacing the original.';
    preview.append(heading, note);
  };
  const updatePath = () => {
    pathLabel.textContent = 'Downloads' + (currentPath.length ? ' / ' + currentPath.join(' / ') : '') + (connected ? '' : ' / not connected');
    up.disabled = busy || !connected || currentPath.length === 0;
  };
  const refreshFolder = async () => {
    if (busy) return;
    if (!connected) {
      setStatus('Connect your Downloads folder first. Choose files remains available without folder access.');
      return;
    }
    setBusy(true);
    try {
      const result = await bridge.list(currentPath);
      if (disposed) return;
      rows = result.items;
      updatePath();
      renderRows();
      setStatus('READING ONLY THE OPEN FOLDER / ' + result.items.length + ' ENTRIES' + (result.capped ? ' / DISPLAY LIMIT REACHED' : ''), 'good');
    } catch (error) {
      connected = false;
      rows = [];
      updatePath();
      renderRows();
      const detail = await bridge.status().catch(() => null);
      if (detail?.name) {
        reconnect.hidden = false;
        reconnect.dataset.available = 'true';
        connect.hidden = true;
      }
      setStatus(String(error).slice(0, 220), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const showFile = async (name: string, row: DownloadsEntry, userGesture: boolean) => {
    if (busy) return;
    selectedName = name;
    selectedRow = row;
    revokePreview();
    renderRows();
    setBusy(true);
    try {
      const file = await bridge.readFile(name, currentPath, userGesture);
      if (disposed || selectedName !== name) return;
      selectedFile = file;
      const heading = document.createElement('strong');
      heading.textContent = file.name;
      const meta = document.createElement('p');
      meta.className = 'd98-downloads-preview-meta';
      meta.textContent = formatBytes(file.size) + ' · ' + (file.type || 'application/octet-stream');
      preview.append(heading, meta);
      const kind = extensionKind(file.name);
      if (kind === 'text' && file.size <= 512 * 1024) {
        const editor = document.createElement('textarea');
        editor.dataset.downloadsTextEditor = 'true';
        editor.setAttribute('aria-label', 'Text file preview and editor');
        editor.spellcheck = false;
        editor.value = (await file.text()).slice(0, 50000);
        const toolbar = document.createElement('div');
        toolbar.className = 'd98-downloads-preview-actions';
        const save = document.createElement('button');
        save.type = 'button';
        save.dataset.downloadsAction = 'save-edited';
        save.textContent = 'SAVE EDITED COPY';
        toolbar.append(save);
        preview.append(editor, toolbar);
      } else if (['image', 'audio', 'video', 'pdf'].includes(kind) && file.size <= 32 * 1024 * 1024) {
        previewUrl = URL.createObjectURL(file);
        if (kind === 'image') {
          const image = document.createElement('img');
          image.src = previewUrl;
          image.alt = 'Preview of ' + file.name;
          preview.append(image);
        } else if (kind === 'audio') {
          const audio = document.createElement('audio');
          audio.controls = true;
          audio.src = previewUrl;
          preview.append(audio);
        } else if (kind === 'video') {
          const video = document.createElement('video');
          video.controls = true;
          video.src = previewUrl;
          preview.append(video);
        } else {
          const link = document.createElement('a');
          link.href = previewUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Open PDF preview';
          preview.append(link);
        }
      } else {
        const note = document.createElement('p');
        note.textContent = file.size > 32 * 1024 * 1024 ? 'Preview is limited to 32 MiB for media and 512 KiB for text. You can still copy this original file into Key Ring.' : 'This file type has no inline preview. You can still copy its original bytes into Key Ring.';
        preview.append(note);
      }
      const actions = document.createElement('div');
      actions.className = 'd98-downloads-preview-actions';
      const importButton = document.createElement('button');
      importButton.type = 'button';
      importButton.dataset.downloadsAction = 'import-selected';
      importButton.textContent = 'COPY TO KEY RING';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.dataset.downloadsAction = 'delete-selected';
      deleteButton.textContent = 'DELETE FROM PC DOWNLOADS';
      actions.append(importButton, deleteButton);
      preview.append(actions);
      setStatus('Selected ' + file.name + ' / NO COPY OR CHANGE UNTIL YOU CHOOSE AN ACTION.');
    } catch (error) {
      setStatus(String(error).slice(0, 220), 'bad');
      showEmptyPreview();
    } finally {
      setBusy(false);
    }
  };
  const syncStatus = async () => {
    try {
      const info = await bridge.status();
      connected = Boolean(info.connected);
      reconnect.hidden = !info.name || connected;
      reconnect.dataset.available = info.name ? 'true' : '';
      connect.hidden = Boolean(info.name) || connected;
      updatePath();
      updateControls();
      if (connected) setStatus('Downloads connected / open the folder to read its current contents.', 'good');
      else setStatus(info.label + ' Files can still be imported using Choose files.');
    } catch (error) {
      connected = false;
      setStatus('DOWNLOADS STATUS UNAVAILABLE / ' + String(error).slice(0, 180), 'bad');
      updateControls();
    }
  };
  const connectFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await bridge.connect();
      connected = true;
      currentPath = [];
      reconnect.hidden = true;
      connect.hidden = true;
      setStatus('Connected to ' + result.name + ' / scanning begins only when this room is opened or refreshed.', 'good');
      setBusy(false);
      await refreshFolder();
    } catch (error) {
      setStatus((error as Error)?.name === 'AbortError' ? 'Folder selection cancelled. No folder was connected.' : String(error).slice(0, 220), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const reconnectFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await bridge.reconnect();
      connected = true;
      reconnect.hidden = true;
      connect.hidden = true;
      currentPath = [];
      setBusy(false);
      await refreshFolder();
    } catch (error) {
      setStatus((error as Error)?.name === 'AbortError' ? 'Permission request cancelled. Downloads remains disconnected until you approve access.' : String(error).slice(0, 220), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const chooseFiles = () => { if (!busy) fileInput.click(); };
  const importChosenFiles = async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (!files.length) return;
    try {
      setBusy(true);
      await importFiles(files);
      setStatus(files.length + ' file(s) copied into Key Ring / PC Downloads unchanged.', 'good');
    } catch (error) {
      setStatus('IMPORT FAILED / ' + String(error).slice(0, 220), 'bad');
    } finally { setBusy(false); }
  };
  const handleDrop = async (event: DragEvent) => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    const files = Array.from(event.dataTransfer.files || []);
    if (!files.length) return;
    try {
      setBusy(true);
      await importFiles(files);
      setStatus(files.length + ' dropped file(s) copied into Key Ring.', 'good');
    } catch (error) { setStatus('IMPORT FAILED / ' + String(error).slice(0, 220), 'bad'); }
    finally { setBusy(false); }
  };
  const handlePaste = async (event: ClipboardEvent) => {
    if (panel.hidden || event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    const files = Array.from(event.clipboardData?.files || []);
    if (!files.length) return;
    event.preventDefault();
    try {
      setBusy(true);
      await importFiles(files);
      setStatus(files.length + ' pasted file(s) copied into Key Ring.', 'good');
    } catch (error) { setStatus('PASTE FAILED / ' + String(error).slice(0, 220), 'bad'); }
    finally { setBusy(false); }
  };
  const onListClick = (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-downloads-item]') : null;
    if (!button || !list.contains(button)) return;
    const name = button.dataset.downloadsItem || '';
    const row = rows.find(item => item.name === name);
    if (!row) return;
    if (row.kind === 'directory') {
      currentPath = [...currentPath, name];
      selectedName = '';
      showEmptyPreview();
      void refreshFolder();
    } else {
      void showFile(name, row, event.isTrusted);
    }
  };
  const onPreviewClick = async (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-downloads-action]') : null;
    if (!button || !selectedName || !selectedRow || !selectedFile) return;
    try {
      if (button.dataset.downloadsAction === 'import-selected') {
        setBusy(true);
        await importFiles([selectedFile]);
        setStatus(selectedName + ' copied into Key Ring / original PC file unchanged.', 'good');
      } else if (button.dataset.downloadsAction === 'save-edited') {
        const editor = preview.querySelector<HTMLTextAreaElement>('[data-downloads-text-editor]');
        if (!editor) return;
        const dot = selectedName.lastIndexOf('.');
        const base = dot > 0 ? selectedName.slice(0, dot) : selectedName;
        const ext = dot > 0 ? selectedName.slice(dot) : '.txt';
        const edited = new Blob([editor.value], { type: selectedFile.type || 'text/plain' });
        setBusy(true);
        const saved = await bridge.writeFile(edited, base + '.edited' + ext, { path: currentPath, userGesture: event.isTrusted });
        setStatus('Saved a separate edited copy / ' + saved.name + ' / original unchanged.', 'good');
        setBusy(false);
        await refreshFolder();
      } else if (button.dataset.downloadsAction === 'delete-selected') {
        setBusy(true);
        const removed = await bridge.removeFile(selectedName, currentPath, { size: selectedRow.size, modified: selectedRow.modified });
        if (removed) {
          selectedName = '';
          selectedRow = null;
          showEmptyPreview();
          setBusy(false);
          await refreshFolder();
          setStatus('File deleted from the connected Downloads folder.', 'good');
        } else {
          setStatus('Delete cancelled. The original file remains in Downloads.');
        }
      }
    } catch (error) {
      setStatus(String(error).slice(0, 220), 'bad');
    } finally { setBusy(false); }
  };
  const onClick = async (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-downloads-action]') : null;
    if (!button || !panel.contains(button)) return;
    switch (button.dataset.downloadsAction) {
      case 'connect': await connectFolder(); break;
      case 'reconnect': await reconnectFolder(); break;
      case 'refresh': await refreshFolder(); break;
      case 'up':
        if (currentPath.length) {
          currentPath = currentPath.slice(0, -1);
          selectedName = '';
          selectedRow = null;
          showEmptyPreview();
          await refreshFolder();
        }
        break;
      case 'disconnect':
        if (window.confirm('Disconnect CURIOID from the selected Downloads folder? Your files will not be changed.')) {
          try {
            await bridge.disconnect();
            connected = false;
            currentPath = [];
            rows = [];
            selectedName = '';
            selectedRow = null;
            revokePreview();
            renderRows();
            updatePath();
            await syncStatus();
            setStatus('Downloads disconnected. Your PC files were not changed.');
          } catch (error) { setStatus(String(error).slice(0, 220), 'bad'); }
        }
        break;
      case 'choose': chooseFiles(); break;
      case 'paste':
        setStatus('Use Ctrl+V while this room is focused, or choose files from this device.');
        break;
    }
  };
  const onSearch = () => renderRows();
  const onDragOver = (event: DragEvent) => {
    if (event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files')) {
      event.preventDefault();
      dropzone.classList.add('is-dragging');
    }
  };
  const onDragLeave = () => dropzone.classList.remove('is-dragging');
  const onDrop = (event: DragEvent) => {
    dropzone.classList.remove('is-dragging');
    void handleDrop(event);
  };

  panel.addEventListener('click', onClick);
  list.addEventListener('click', onListClick);
  preview.addEventListener('click', onPreviewClick);
  search.addEventListener('input', onSearch);
  fileInput.addEventListener('change', importChosenFiles);
  dropzone.addEventListener('dragover', onDragOver);
  dropzone.addEventListener('dragleave', onDragLeave);
  dropzone.addEventListener('drop', onDrop);
  panel.addEventListener('paste', handlePaste);
  document.addEventListener('paste', handlePaste, true);

  const open = async () => {
    if (disposed) return;
    panel.hidden = false;
    await syncStatus();
    if (connected) await refreshFolder();
    else {
      rows = [];
      renderRows();
      updatePath();
      showEmptyPreview();
    }
  };
  const dispose = () => {
    disposed = true;
    panel.removeEventListener('click', onClick);
    list.removeEventListener('click', onListClick);
    preview.removeEventListener('click', onPreviewClick);
    search.removeEventListener('input', onSearch);
    fileInput.removeEventListener('change', importChosenFiles);
    dropzone.removeEventListener('dragover', onDragOver);
    dropzone.removeEventListener('dragleave', onDragLeave);
    dropzone.removeEventListener('drop', onDrop);
    panel.removeEventListener('paste', handlePaste);
    document.removeEventListener('paste', handlePaste, true);
    revokePreview();
  };

  updateControls();
  showEmptyPreview();
  return { open, dispose };
}
