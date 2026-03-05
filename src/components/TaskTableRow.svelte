<script lang="ts">
  import {createEventDispatcher, tick} from 'svelte'
  import type {ListableTask, TaskTableColumnConfig} from '../types'
  import {ValidationError} from '../types'
  import {getMockAPI} from '../mockApi'
  import Tr from './stubs/Tr.svelte'
  import Td from './stubs/Td.svelte'
  import StatusBadge from './stubs/StatusBadge.svelte'
  import UserAvatar from './stubs/UserAvatar.svelte'
  import Pill from './stubs/Pill.svelte'
  import MediaThumbnail from './stubs/MediaThumbnail.svelte'
  import {formatDisplayDate} from '../utils'

  export let task: ListableTask
  export let columnConfig: TaskTableColumnConfig
  export let isSelected: boolean = false
  export let isSelectColumnVisible: boolean = true
  export let rowIndex: number = 0

  const dispatch = createEventDispatcher<{
    selected: ListableTask
    updated: ListableTask
    checkboxSelectionChange: {
      taskId: string
      selected: boolean
      shiftKey: boolean
      rowIndex: number
    }
  }>()

  // --- Inline editing state ---
  let isEditing = false
  let editValue = ''
  let isSaving = false
  let errorMessage: string | null = null
  let inputElement: HTMLInputElement | null = null

  async function enterEditMode(): Promise<void> {
    if (isSaving) return
    errorMessage = null
    editValue = task.title
    isEditing = true
    await tick()
    inputElement?.focus()
    inputElement?.select()
  }

  function cancelEdit(): void {
    isEditing = false
    editValue = ''
    errorMessage = null
  }

  async function saveEdit(): Promise<void> {
    const trimmed = editValue.trim()

    if (trimmed === task.title) {
      cancelEdit()
      return
    }

    if (trimmed.length === 0) {
      errorMessage = 'Title cannot be empty'
      inputElement?.focus()
      return
    }

    isSaving = true
    errorMessage = null

    try {
      const api = getMockAPI()
      const updatedTask = await api.updateTask(task.id, {title: trimmed})
      dispatch('updated', updatedTask)
      isEditing = false
      editValue = ''
    } catch (err) {
      if (err instanceof ValidationError) {
        errorMessage = err.messages.join(', ')
      } else {
        errorMessage = 'Failed to save. Press Enter to retry.'
      }
      await tick()
      inputElement?.focus()
    } finally {
      isSaving = false
    }
  }

  function handleInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveEdit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancelEdit()
    }
  }

  function handleInputBlur(): void {
    if (isSaving) return
    if (errorMessage) return
    saveEdit()
  }

  function handleClick(): void {
    if (!isEditing) {
      dispatch('selected', task)
    }
  }

  function handleCheckboxChange(event: Event): void {
    const target = event.target as HTMLInputElement
    const mouseEvent = event as MouseEvent & {currentTarget: HTMLInputElement}

    dispatch('checkboxSelectionChange', {
      taskId: task.id,
      selected: target.checked,
      shiftKey: mouseEvent.shiftKey || false,
      rowIndex,
    })
  }
</script>

<Tr on:click={handleClick}>
  {#if isSelectColumnVisible && columnConfig.showCheckbox}
    <Td
      style="text-align: center; padding: 0.5rem;"
      on:click={(e) => {
        e.stopPropagation()
      }}
    >
      <input
        type="checkbox"
        checked={isSelected}
        on:change={handleCheckboxChange}
        on:click={(e) => {
          e.stopPropagation()
        }}
      />
    </Td>
  {/if}

  {#if columnConfig.showStatus}
    <Td style="padding: 0.5rem;">
      <StatusBadge status={task.status} />
    </Td>
  {/if}

  {#if columnConfig.showNumber}
    <Td style="padding: 0.5rem;">
      <span style="font-family: monospace; color: #71717a;">{task.number}</span>
    </Td>
  {/if}

  {#if columnConfig.showTitle}
    <Td
      style="padding: 0.5rem;"
      truncate={!isEditing}
      on:click={(e) => {
        e.stopPropagation()
        if (!isEditing) enterEditMode()
      }}
    >
      <div style="display: flex; align-items: center; gap: 0.5rem;">
        {#if task.photoCount > 0}
          <MediaThumbnail
            src={task.featuredPhotoUrl}
            alt={task.title}
            photoCount={task.photoCount}
            on:click={(e) => {
              e.stopPropagation()
              alert(`View ${task.photoCount} photo${task.photoCount > 1 ? 's' : ''}`)
            }}
          />
        {/if}

        {#if isEditing}
          <div class="title-edit-container">
            <div class="title-edit-input-row" class:saving={isSaving}>
              <input
                bind:this={inputElement}
                bind:value={editValue}
                type="text"
                class="title-edit-input"
                class:input-error={!!errorMessage}
                disabled={isSaving}
                on:keydown={handleInputKeydown}
                on:blur={handleInputBlur}
                on:click|stopPropagation
              />
              {#if isSaving}
                <span class="saving-indicator">Saving…</span>
              {/if}
            </div>
            {#if errorMessage}
              <div class="edit-error">
                <span class="material-symbols-rounded" style="font-size: 14px; color: #dc2626;">error</span>
                <span>{errorMessage}</span>
                <button
                  class="error-dismiss"
                  on:click|stopPropagation={cancelEdit}
                >
                  Cancel
                </button>
              </div>
            {/if}
          </div>
        {:else}
          <span class="editable-title" title="Click to edit">{task.title}</span>
        {/if}
      </div>
    </Td>
  {/if}

  {#if columnConfig.showProjectName}
    <Td style="padding: 0.5rem;">
      {task.projectName}
    </Td>
  {/if}

  {#if columnConfig.showDueDate}
    <Td style="padding: 0.5rem;">
      {task.dueDate ? formatDisplayDate(task.dueDate) : '—'}
    </Td>
  {/if}

  {#if columnConfig.showCoordinator}
    <Td style="padding: 0.5rem;">
      {#if task.coordinatorInitials}
        <UserAvatar
          initials={task.coordinatorInitials}
          fullName={task.coordinatorName || undefined}
        />
      {:else}
        <span style="color: #a1a1aa;">—</span>
      {/if}
    </Td>
  {/if}

  {#if columnConfig.showAssignedTo}
    <Td style="padding: 0.5rem;">
      {#if task.assignedToInitials}
        <UserAvatar
          initials={task.assignedToInitials}
          fullName={task.assignedToName || undefined}
        />
      {:else}
        <span style="color: #a1a1aa;">—</span>
      {/if}
    </Td>
  {/if}

  {#if columnConfig.showUpdates}
    <Td style="padding: 0.5rem;">
      {#if task.updatesCount > 0}
        <span style="font-size: 0.875rem; color: #71717a;">
          {task.updatesCount} update{task.updatesCount > 1 ? 's' : ''}
        </span>
      {:else}
        <span style="color: #a1a1aa;">—</span>
      {/if}
    </Td>
  {/if}

  {#if columnConfig.showTags}
    <Td style="padding: 0.5rem;">
      {#if task.tags && task.tags.length > 0}
        <div style="display: flex; gap: 0.25rem; flex-wrap: wrap;">
          {#each task.tags.slice(0, 2) as tag}
            <Pill {tag} />
          {/each}
          {#if task.tags.length > 2}
            <Pill label={`+${task.tags.length - 2}`} variant="default" />
          {/if}
        </div>
      {:else}
        <span style="color: #a1a1aa;">—</span>
      {/if}
    </Td>
  {/if}

  {#if columnConfig.showWorkOrder}
    <Td style="padding: 0.5rem;">
      {#if task.workOrderId}
        <a
          href={`/work-orders/${task.workOrderId}`}
          style="color: #3b82f6; text-decoration: underline; cursor: pointer;"
          on:click={(e) => {
            e.stopPropagation()
            alert(`View work order: ${task.workOrderId}`)
          }}
        >
          #{task.workOrderNumber}
        </a>
      {:else}
        <span style="color: #a1a1aa;">—</span>
      {/if}
    </Td>
  {/if}

  {#if columnConfig.showArea}
    <Td style="padding: 0.5rem;">
      {task.areaName || '—'}
    </Td>
  {/if}
</Tr>

<style>
  .editable-title {
    cursor: text;
    border-bottom: 1px dashed transparent;
    transition: border-color 0.15s, color 0.15s;
    padding-bottom: 1px;
  }

  .editable-title:hover {
    border-bottom-color: #a1a1aa;
  }

  .title-edit-container {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    flex: 1;
    min-width: 0;
  }

  .title-edit-input-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .title-edit-input-row.saving {
    opacity: 0.6;
  }

  .title-edit-input {
    flex: 1;
    padding: 0.25rem 0.5rem !important;
    font-size: 0.875rem !important;
    border: 1px solid #18181b !important;
    border-radius: 0.25rem !important;
    outline: none !important;
  }

  .title-edit-input:focus {
    box-shadow: 0 0 0 2px rgba(24, 24, 27, 0.15);
  }

  .title-edit-input.input-error {
    border-color: #dc2626 !important;
  }

  .title-edit-input.input-error:focus {
    box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.15);
  }

  .saving-indicator {
    font-size: 0.75rem;
    color: #71717a;
    white-space: nowrap;
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }

  .edit-error {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.75rem;
    color: #dc2626;
  }

  .error-dismiss {
    margin-left: 0.25rem;
    padding: 0 0.375rem !important;
    font-size: 0.7rem !important;
    border: 1px solid #e4e4e7 !important;
    border-radius: 0.25rem !important;
    background: white !important;
    color: #52525b !important;
    cursor: pointer;
    line-height: 1.4;
  }

  .error-dismiss:hover {
    background: #f4f4f5 !important;
  }
</style>