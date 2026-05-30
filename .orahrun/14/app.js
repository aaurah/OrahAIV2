document.getElementById('greetButton').addEventListener('click', function() {
    const greetingMessage = document.getElementById('greetingMessage');
    greetingMessage.textContent = 'Hi there! 👋';
    greetingMessage.classList.remove('hidden');
});