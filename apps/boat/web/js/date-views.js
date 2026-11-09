/* Adapters for legacy Task and Today DOM. No shared date leaks across modules. */
(function () {
  const B = window.BOAT;
  if (!B?.dates) return;
  const D = B.dates;
  let taskPicker;
  function taskFilter() {
    const selected = D.get('todo');
    const sub = B.taskHub?.current();
    document.querySelectorAll('#todoTasksView .task-row').forEach(row => {
      const deadline = row.dataset.deadline;
      row.classList.toggle('boat-date-hidden', Boolean(deadline) && dateKey(deadline) !== selected);
    });
    if (typeof window.applyDoneFilters === 'function') window.applyDoneFilters();
    document.querySelectorAll('#feedbackList .feedback-row').forEach(row => {
      row.classList.toggle('boat-date-hidden', dateKey(row.dataset.createdAt) !== selected);
    });
    document.querySelectorAll('#reviewsView [data-review-id]').forEach(row => {
      const done = [...document.querySelectorAll('#doneList .done-row')].find(item => item.dataset.taskId === row.dataset.reviewId);
      row.classList.toggle('boat-date-hidden', !done || completedDateKey(done) !== selected);
    });
    const count = document.getElementById('completedTabCount');
    if (count) count.textContent = String([...document.querySelectorAll('#doneList .done-row')].filter(row=>completedDateKey(row)===selected).length);
    let hint = taskPicker?.querySelector('.boat-task-date-note');
    if (hint) hint.remove();
    if (sub === 'todo' && taskPicker) {
      hint=document.createElement('p');hint.className='boat-task-date-note';hint.textContent='按截止日查看，未设日期的待办始终保留。';taskPicker.appendChild(hint);
    }
  }
  function mountTask() {
    const key = !document.getElementById('doneScreen')?.classList.contains('hidden') ? 'done'
      : !document.getElementById('todoScreen')?.classList.contains('hidden') ? 'todo' : null;
    if (!key) { if (taskPicker) taskPicker.hidden=true; return; }
    const screen = document.getElementById(key === 'done' ? 'doneScreen' : 'todoScreen');
    if (!screen) return;
    if (!taskPicker) taskPicker=document.createElement('div');
    taskPicker.hidden=false;
    screen.querySelector('.work-head').insertAdjacentElement('afterend',taskPicker);
    D.mount(taskPicker,key,key === 'done' ? '完成任务' : '待办');
    taskFilter();
  }
  function ideaFilter() {
    document.querySelectorAll('#ideaList .idea-row').forEach(row => {
      row.classList.toggle('boat-date-hidden', dateKey(row.dataset.createdAt) !== D.get('idea'));
    });
  }
  function init() {
    const ideaPicker = document.getElementById('boatIdeaDate');
    if (ideaPicker) D.mount(ideaPicker,'idea','灵感');
    D.subscribe('idea', ideaFilter);
    ideaFilter();
    const screen = document.getElementById('todayScreen');
    if (screen) {
      const picker=document.createElement('div');picker.id='boatTodayDate';
      const old=screen.querySelector('.cal-month');screen.insertBefore(picker,old);
      if (old) old.hidden=true;
      D.mount(picker,'today','回顾');
      D.subscribe('today', value => {
        calSelectedDate=new Date(value+'T12:00:00');calViewDate=new Date(value+'T12:00:00');renderCal();
      });
    }
    D.subscribe('todo', taskFilter);
    D.subscribe('done', taskFilter);
    document.addEventListener('boat-task-view',mountTask);
    mountTask();
    const screenObserver = new MutationObserver(mountTask);
    ['todoScreen','doneScreen'].forEach(id => {
      const screen = document.getElementById(id);
      if (screen) screenObserver.observe(screen,{attributes:true,attributeFilter:['class']});
    });
    let queued=false;
    const observer=new MutationObserver(()=>{
      if (queued) return; queued=true;
      queueMicrotask(()=>{queued=false; ideaFilter(); if(B.taskHub?.current())taskFilter();});
    });
    ['todoTasksView','doneList','ideaList','feedbackList','pendingReviews','reviewedList'].forEach(id=>{
      const element=document.getElementById(id);if(element)observer.observe(element,{childList:true,subtree:true});
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
