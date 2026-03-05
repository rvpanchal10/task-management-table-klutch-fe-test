<script lang="ts">
  import {onMount} from 'svelte'
  import {ValidationError, type ListableTask, type TaskStatus, type TaskTableColumnConfig} from './types'
  import {MOCK_TASKS} from './mockData'
  import {initializeMockAPI, getMockAPI} from './mockApi'
  import TaskTableRow from './components/TaskTableRow.svelte'

  let tasks: ListableTask[] = []
  let selectedTaskIds = new Set<string>()

  let lastClickedRowIndex: number | null = null

  let isBulkUpdating = false
  let bulkError: string | null = null
  let bulkSuccessMessage: string | null = null
  let statusDropdownOpen = false

  const ALL_STATUSES: {value: TaskStatus; label: string}[] = [
    {value: 'Open', label: 'Open'},
    {value: 'InProgress', label: 'In Progress'},
    {value: 'InReview', label: 'In Review'},
    {value: 'Completed', label: 'Completed'},
    {value: 'Canceled', label: 'Canceled'},
  ]

  const columnConfig: TaskTableColumnConfig = {
    showCheckbox: true,
    showStatus: true,
    showNumber: true,
    showTitle: true,
    showProjectName: true,
    showDueDate: true,
    showCoordinator: true,
    showAssignedTo: true,
    showUpdates: true,
    showTags: true,
    showWorkOrder: true,
    showArea: true,
  }

  onMount(() => {
    initializeMockAPI(MOCK_TASKS)
    const api = getMockAPI()
    tasks = api.getAllTasks()

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as HTMLElement
      if (!target.closest('.status-dropdown-container')) {
        statusDropdownOpen = false
      }
    }

    document.addEventListener('click', handleOutsideClick)

    return () => document.removeEventListener('click', handleOutsideClick)
  })

  function handleTaskSelected(event: CustomEvent<ListableTask>): void {
    console.log('Task selected:', event.detail)
    alert(`Opened task: ${event.detail.title}`)
  }

  function handleTaskUpdated(event: CustomEvent<ListableTask>): void {
    const updatedTask = event.detail
    tasks = tasks.map(t => t.id === updatedTask.id ? updatedTask : t)
  }

  function handleCheckboxChange(event: CustomEvent<{
    taskId: string
    selected: boolean
    shiftKey: boolean
    rowIndex: number
  }>): void {
    const { taskId, selected, shiftKey, rowIndex } = event.detail

    bulkError = null
    bulkSuccessMessage = null

    if (shiftKey && lastClickedRowIndex !== null && lastClickedRowIndex !== rowIndex) {
      const start = Math.min(lastClickedRowIndex, rowIndex)
      const end = Math.max(lastClickedRowIndex, rowIndex)

      for (let i = start; i <= end; i++) {
        const id = tasks[i]?.id
        if (id) {
          if (selected) {
            selectedTaskIds.add(id)
          } else {
            selectedTaskIds.delete(id)
          }
        }
      }
      selectedTaskIds = selectedTaskIds 
    } else {
      if (selected) {
        selectedTaskIds.add(taskId)
      } else {
        selectedTaskIds.delete(taskId)
      }
      selectedTaskIds = selectedTaskIds
    }

    lastClickedRowIndex = rowIndex
  }

  function selectAll(): void {
    selectedTaskIds = new Set(tasks.map(t => t.id))
  }

  function clearSelection(): void {
    selectedTaskIds = new Set()
    lastClickedRowIndex = null
    bulkError = null
    bulkSuccessMessage = null
    statusDropdownOpen = false
  }

  async function bulkChangeStatus(newStatus: TaskStatus): Promise<void> {
    statusDropdownOpen = false
    const ids = Array.from(selectedTaskIds)
    if (ids.length === 0) return

    isBulkUpdating = true
    bulkError = null
    bulkSuccessMessage = null

    try {
      const api = getMockAPI()
      const updatedTasks = await api.updateTasksBatch(ids, {status: newStatus})

      const updatedMap = new Map(updatedTasks.map(t => [t.id, t]))
      tasks = tasks.map(t => updatedMap.get(t.id) ?? t)

      const label = ALL_STATUSES.find(s => s.value === newStatus)?.label ?? newStatus
      bulkSuccessMessage = `${updatedTasks.length} task${updatedTasks.length === 1 ? '' : 's'} updated to "${label}"`

      // Clear selection after successful bulk update
      selectedTaskIds = new Set()
      lastClickedRowIndex = null
    } catch (err) {
      if (err instanceof ValidationError) {
        bulkError = err.messages.join(', ')
      } else {
        bulkError = 'Failed to update tasks. Please try again.'
      }
    } finally {
      isBulkUpdating = false
    }
  }

  $: isSelectColumnVisible = selectedTaskIds.size > 0 || true
  $: selectionCount = selectedTaskIds.size
</script>

<div class="p-4">
  <div class="flex items-center justify-between gap-4" style="margin-bottom: 1rem;">
    <h1 style="font-size: 1.5rem; font-weight: 600; margin: 0;">
      Task Management Table
    </h1>
    <div class="flex gap-2">
      <button on:click={selectAll}>Select All</button>
      <button on:click={clearSelection}>Clear Selection</button>
    </div>
  </div>

  {#if selectionCount > 0}
    <div
      class="bulk-action-bar"
      class:bulk-loading={isBulkUpdating}
    >
      <div class="bulk-action-left">
        <span class="bulk-action-check">
          <span class="material-symbols-rounded" style="font-size: 18px; color: white;">check</span>
        </span>
        <strong>{selectionCount}</strong>
        task{selectionCount === 1 ? '' : 's'} selected
      </div>

      <div class="bulk-action-right">
        <div class="status-dropdown-container">
          <button
            class="bulk-btn"
            disabled={isBulkUpdating}
            on:click|stopPropagation={() => { statusDropdownOpen = !statusDropdownOpen }}
          >
            {#if isBulkUpdating}
              <span class="spinner"></span>
              Updating…
            {:else}
              <span class="material-symbols-rounded" style="font-size: 16px;">swap_horiz</span>
              Change Status
              <span class="material-symbols-rounded" style="font-size: 16px;">
                {statusDropdownOpen ? 'expand_less' : 'expand_more'}
              </span>
            {/if}
          </button>

          {#if statusDropdownOpen}
            <div class="status-dropdown">
              {#each ALL_STATUSES as {value, label}}
                <button
                  class="status-option"
                  on:click|stopPropagation={() => bulkChangeStatus(value)}
                >
                  {label}
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <button
          class="bulk-btn cancel-btn"
          disabled={isBulkUpdating}
          on:click={clearSelection}
        >
          Cancel
        </button>
      </div>
    </div>
  {/if}

  {#if bulkError}
    <div class="bulk-feedback bulk-feedback-error">
      <span class="material-symbols-rounded" style="font-size: 18px;">error</span>
      {bulkError}
      <button class="feedback-dismiss" on:click={() => { bulkError = null }}>Dismiss</button>
    </div>
  {/if}

  {#if bulkSuccessMessage}
    <div class="bulk-feedback bulk-feedback-success">
      <span class="material-symbols-rounded" style="font-size: 18px;">check_circle</span>
      {bulkSuccessMessage}
      <button class="feedback-dismiss" on:click={() => { bulkSuccessMessage = null }}>Dismiss</button>
    </div>
  {/if}

  <div class="rounded-lg shadow" style="overflow-x: auto;">
    <table>
      <thead>
        <tr>
          {#if columnConfig.showCheckbox}
            <th style="width: 50px; text-align: center;">
              <input
                type="checkbox"
                checked={selectedTaskIds.size === tasks.length && tasks.length > 0}
                indeterminate={selectedTaskIds.size > 0 && selectedTaskIds.size < tasks.length}
                on:change={(e) => {
                  if (e.currentTarget.checked) {
                    selectAll()
                  } else {
                    clearSelection()
                  }
                }}
              />
            </th>
          {/if}
          {#if columnConfig.showStatus}<th style="width: 80px;">Status</th>{/if}
          {#if columnConfig.showNumber}<th style="width: 100px;">Number</th>{/if}
          {#if columnConfig.showTitle}<th>Title</th>{/if}
          {#if columnConfig.showProjectName}<th style="width: 180px;">Project</th>{/if}
          {#if columnConfig.showDueDate}<th style="width: 120px;">Due Date</th>{/if}
          {#if columnConfig.showCoordinator}<th style="width: 80px;">Coordinator</th>{/if}
          {#if columnConfig.showAssignedTo}<th style="width: 120px;">Assigned To</th>{/if}
          {#if columnConfig.showUpdates}<th style="width: 120px;">Updates</th>{/if}
          {#if columnConfig.showTags}<th style="width: 150px;">Tags</th>{/if}
          {#if columnConfig.showWorkOrder}<th style="width: 120px;">Work Order</th>{/if}
          {#if columnConfig.showArea}<th style="width: 120px;">Area</th>{/if}
        </tr>
      </thead>
      <tbody class:bulk-loading={isBulkUpdating}>
        {#each tasks as task, index (task.id)}
          <TaskTableRow
            {task}
            {columnConfig}
            isSelected={selectedTaskIds.has(task.id)}
            {isSelectColumnVisible}
            rowIndex={index}
            on:selected={handleTaskSelected}
            on:updated={handleTaskUpdated}
            on:checkboxSelectionChange={handleCheckboxChange}
          />
        {/each}
      </tbody>
    </table>
  </div>

  <div class="p-4 bg-white border rounded-lg" style="margin-top: 2rem;">
    <h2 style="font-size: 1.25rem; font-weight: 600; margin-top: 0;">Your Tasks</h2>
    <ul style="line-height: 1.8;">
      <li><strong>Task 1:</strong> Implement inline editing for the task title field</li>
      <li><strong>Task 2:</strong> Add batch update API and bulk actions UI</li>
    </ul>
    <p style="margin-top: 1rem; color: #52525b;">
      <strong>Tip:</strong> Hold <kbd style="padding: 0.1rem 0.35rem; background: #f4f4f5; border: 1px solid #d4d4d8; border-radius: 0.25rem; font-size: 0.8rem;">Shift</kbd> and click checkboxes to select a range.
    </p>
  </div>
</div>

<style>
  .bulk-action-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.625rem 1rem;
    margin-bottom: 0.75rem;
    background: #18181b;
    color: white;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    transition: opacity 0.15s;
  }

  .bulk-action-bar.bulk-loading {
    opacity: 0.7;
    pointer-events: none;
  }

  .bulk-action-left {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .bulk-action-check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    background: #3b82f6;
    border-radius: 0.25rem;
    flex-shrink: 0;
  }

  .bulk-action-right {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .bulk-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.75rem;
    font-size: 0.8125rem;
    font-weight: 500;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 0.375rem;
    background: rgba(255, 255, 255, 0.1);
    color: white;
    cursor: pointer;
    transition: background 0.15s;
  }

  .bulk-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.2);
  }

  .bulk-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .cancel-btn {
    border-color: transparent;
    background: transparent;
  }

  .cancel-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
  }

  .status-dropdown-container {
    position: relative;
  }

  .status-dropdown {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    min-width: 160px;
    background: white;
    border: 1px solid #e4e4e7;
    border-radius: 0.5rem;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
    z-index: 50;
    overflow: hidden;
  }

  .status-option {
    display: block;
    width: 100%;
    text-align: left;
    padding: 0.5rem 0.75rem;
    font-size: 0.8125rem;
    color: #18181b;
    border: none;
    border-radius: 0;
    background: white;
    cursor: pointer;
  }

  .status-option:hover {
    background: #f4f4f5;
  }

  .status-option:not(:last-child) {
    border-bottom: 1px solid #f4f4f5;
  }

  .bulk-feedback {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.625rem 1rem;
    margin-bottom: 0.75rem;
    border-radius: 0.5rem;
    font-size: 0.8125rem;
  }

  .bulk-feedback-error {
    background: #fef2f2;
    color: #991b1b;
    border: 1px solid #fecaca;
  }

  .bulk-feedback-success {
    background: #f0fdf4;
    color: #166534;
    border: 1px solid #bbf7d0;
  }

  .feedback-dismiss {
    margin-left: auto;
    padding: 0.125rem 0.5rem !important;
    font-size: 0.75rem !important;
    background: transparent !important;
    border: 1px solid currentColor !important;
    border-radius: 0.25rem !important;
    color: inherit !important;
    cursor: pointer;
  }

  .feedback-dismiss:hover {
    opacity: 0.7;
  }

  .spinner {
    display: inline-block;
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  tbody.bulk-loading {
    opacity: 0.5;
    pointer-events: none;
  }
</style>