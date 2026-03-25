document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const addTopicForm = document.getElementById('add-topic-form');
    const updateProgressForm = document.getElementById('update-progress-form');
    const nextDayBtn = document.getElementById('next-day-btn');
    const generatePlanBtn = document.getElementById('generate-plan-btn');
    const currentDayDisplay = document.getElementById('current-day-display');
    
    const topicsContainer = document.getElementById('topics-container');
    const planContainer = document.getElementById('plan-container');
    const planStatus = document.getElementById('plan-status');
    const updateTopicSelect = document.getElementById('update-topic-select');

    // Initial Data Fetch
    fetchTopics();

    // Event Listeners
    addTopicForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const requestBody = {
            name: document.getElementById('topic-name').value,
            subject: document.getElementById('topic-subject').value,
            difficulty: parseInt(document.getElementById('topic-difficulty').value),
            estimatedHours: parseFloat(document.getElementById('topic-hours').value),
            deadlineDay: parseInt(document.getElementById('topic-deadline').value)
        };

        try {
            const res = await fetch('/add_topic', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            });
            if (res.ok) {
                addTopicForm.reset();
                fetchTopics();
            } else {
                const data = await res.json();
                alert(`Error: ${data.detail}`);
            }
        } catch (err) {
            console.error(err);
        }
    });

    updateProgressForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const requestBody = {
            topicName: document.getElementById('update-topic-select').value,
            hours: parseFloat(document.getElementById('update-hours').value)
        };

        try {
            const res = await fetch('/update_progress', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            });
            if (res.ok) {
                updateProgressForm.reset();
                fetchTopics();
            }
        } catch (err) {
            console.error(err);
        }
    });

    nextDayBtn.addEventListener('click', async () => {
        try {
            const res = await fetch('/next_day', { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                currentDayDisplay.textContent = `Day ${data.currentDay}`;
                fetchTopics();
            }
        } catch (err) {
            console.error(err);
        }
    });

    generatePlanBtn.addEventListener('click', async () => {
        const hoursAvailable = parseFloat(document.getElementById('hours-available').value);
        if (isNaN(hoursAvailable) || hoursAvailable <= 0) return;

        planStatus.textContent = "Generating...";
        planContainer.innerHTML = `<div class="empty-state">Calculating optimal path...</div>`;

        try {
            const res = await fetch('/generate_plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hoursAvailable })
            });
            if (res.ok) {
                const data = await res.json();
                renderPlan(data.plan, data.remainingHours);
            }
        } catch (err) {
            console.error(err);
            planStatus.textContent = "Failed";
        }
    });

    // Helper Functions
    async function fetchTopics() {
        try {
            const res = await fetch('/topics');
            const data = await res.json();
            currentDayDisplay.textContent = `Day ${data.currentDay}`;
            renderTopics(data.topics, data.currentDay);
            updateSelectOptions(data.topics);
        } catch (err) {
            console.error(err);
        }
    }

    function renderTopics(topics, currentDay) {
        topicsContainer.innerHTML = '';
        if (topics.length === 0) {
            topicsContainer.innerHTML = `<div class="empty-state">No topics added yet.</div>`;
            return;
        }

        topics.forEach((topic, index) => {
            const progressPercent = Math.min((topic.completedHours / topic.estimatedHours) * 100, 100);
            const daysRemaining = topic.deadlineDay - currentDay + 1;
            
            let urgencyClass = 'urgency-low';
            if (daysRemaining <= 2) urgencyClass = 'urgency-high';
            else if (daysRemaining <= 5) urgencyClass = 'urgency-med';

            const card = document.createElement('div');
            card.className = `card animated ${urgencyClass}`;
            card.style.animationDelay = `${index * 0.1}s`;

            card.innerHTML = `
                <div class="card-header">
                    <div>
                        <div class="card-title">${topic.name}</div>
                        <div class="card-subtitle">${topic.subject}</div>
                    </div>
                </div>
                <div class="card-body">
                    <div class="progress-wrapper">
                        <div class="progress-header">
                            <span>Progress</span>
                            <span>${topic.completedHours} / ${topic.estimatedHours} hrs</span>
                        </div>
                        <div class="progress-track">
                            <div class="progress-fill" style="width: ${progressPercent}%"></div>
                        </div>
                    </div>
                    <div class="details-row">
                        <div class="detail-item">
                            <span class="detail-value">Diff: ${topic.difficulty}/5</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-value ${daysRemaining <= 0 ? 'text-danger' : ''}">
                                Due in ${daysRemaining} day(s)
                            </span>
                        </div>
                    </div>
                </div>
            `;
            topicsContainer.appendChild(card);
        });
    }

    function renderPlan(plan, remainingHours) {
        planContainer.innerHTML = '';
        if (plan.length === 0) {
            planStatus.textContent = "No topics left!";
            planContainer.innerHTML = `<div class="empty-state">No further topics to study today. Relax!</div>`;
            return;
        }

        planStatus.textContent = `Generated (Leftover: ${remainingHours}h)`;
        
        plan.forEach((item, index) => {
            const card = document.createElement('div');
            card.className = `card animated`;
            card.style.animationDelay = `${index * 0.1}s`;

            card.innerHTML = `
                <div class="card-header">
                    <div>
                        <div class="card-title">${item.name}</div>
                        <div class="card-subtitle">Study for <strong>${item.assignedHours} hours</strong></div>
                    </div>
                    <div class="score-badge">Score: ${item.score.toFixed(1)}</div>
                </div>
                
                <div class="explanation-box">
                    <div class="explanation-item">
                        <span class="explanation-label">Difficulty</span>
                        <span class="explanation-val">${item.explanation.difficulty}</span>
                    </div>
                    <div class="explanation-item">
                        <span class="explanation-label">Urgency</span>
                        <span class="explanation-val">${item.explanation.urgency.toFixed(2)}</span>
                    </div>
                    <div class="explanation-item">
                        <span class="explanation-label">Remaining H</span>
                        <span class="explanation-val">${item.explanation.remaining}</span>
                    </div>
                </div>
            `;
            planContainer.appendChild(card);
        });
    }

    function updateSelectOptions(topics) {
        // Keep the first option
        const firstOption = updateTopicSelect.options[0];
        updateTopicSelect.innerHTML = '';
        updateTopicSelect.appendChild(firstOption);

        topics.forEach(topic => {
            const option = document.createElement('option');
            option.value = topic.name;
            option.textContent = topic.name;
            updateTopicSelect.appendChild(option);
        });
    }
});
