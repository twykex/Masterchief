// Local clock — computed client-side, no server dependency.

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

export function initClock() {
    const clockEl = document.getElementById('clock');
    const secondsEl = document.getElementById('clock-seconds');
    const ampmEl = document.getElementById('clock-ampm');
    const dateEl = document.getElementById('date');

    function update() {
        const now = new Date();
        let hours = now.getHours();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        clockEl.textContent = `${hours}:${String(now.getMinutes()).padStart(2, '0')}`;
        secondsEl.textContent = String(now.getSeconds()).padStart(2, '0');
        ampmEl.textContent = ampm;
        dateEl.textContent = `${DAYS[now.getDay()]} · ${MONTHS[now.getMonth()]} ${now.getDate()}`;
    }

    update();
    setInterval(update, 250);
}
