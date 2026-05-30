const askButton = document.getElementById('askButton');
const userInput = document.getElementById('userInput');
const responseContainer = document.getElementById('responseContainer');

askButton.addEventListener('click', async () => {
    const query = userInput.value;
    if (!query) return;
    responseContainer.innerHTML = '<p>Loading...</p>';

    try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=35.6895&longitude=139.6917&hourly=temperature_2m`);
        const data = await response.json();
        const result = data.hourly.temperature_2m[0];
        responseContainer.innerHTML = `<p>The current temperature is ${result}°C.</p>`;
    } catch (error) {
        responseContainer.innerHTML = '<p>Error fetching data. Please try again.</p>';
    }
});