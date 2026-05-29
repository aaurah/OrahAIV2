const button = document.getElementById('getWeather');
const weatherResults = document.getElementById('weatherResults');

button.addEventListener('click', async () => {
    const location = document.getElementById('location').value;
    if (!location) return;
    const apiUrl = `https://api.open-meteo.com/v1/forecast?latitude={latitude}&longitude={longitude}&daily=temperature_2m_min,temperature_2m_max,precipitation_sum&timezone=America/New_York`;

    // Replace with actual latitude and longitude fetching logic
    const latitude = 40.7128; // Example: New York
    const longitude = -74.0060; // Example: New York

    try {
        const response = await fetch(apiUrl.replace('{latitude}', latitude).replace('{longitude}', longitude));
        const data = await response.json();
        displayWeather(data);
    } catch (error) {
        console.error('Error fetching weather data:', error);
    }
});

function displayWeather(data) {
    weatherResults.innerHTML = '';
    data.daily.time.forEach((time, index) => {
        const tempMin = data.daily.temperature_2m_min[index];
        const tempMax = data.daily.temperature_2m_max[index];
        const precipitation = data.daily.precipitation_sum[index];

        const card = document.createElement('div');
        card.classList.add('card');
        card.innerHTML = `<h2>${new Date(time).toLocaleDateString()}</h2>
                          <h3>Min: ${tempMin}°C</h3>
                          <h3>Max: ${tempMax}°C</h3>
                          <p>Precipitation: ${precipitation}mm</p>`;
        weatherResults.appendChild(card);
    });
}