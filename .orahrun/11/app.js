const getWeatherButton = document.getElementById('getWeather');
const weatherResultDiv = document.getElementById('weatherResult');

getWeatherButton.addEventListener('click', async () => {
    const location = document.getElementById('location').value;
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=35.6895&longitude=139.6917&hourly=temperature_2m,precipitation_sum&daily=weathercode,sunrise,sunset,temperature_2m_max,temperature_2m_min&timezone=Asia%2FTokyo`);

    if (!response.ok) {
        weatherResultDiv.innerHTML = '<p>Error getting weather data. Please try again.</p>';
        return;
    }

    const data = await response.json();
    renderWeather(data);
});

function renderWeather(data) {
    weatherResultDiv.innerHTML = '';
    const daily = data.daily;
    daily.time.forEach((date, index) => {
        const forecastDiv = document.createElement('div');
        forecastDiv.className = 'forecast';
        forecastDiv.innerHTML = `<h2>${new Date(date).toLocaleDateString()}</h2>\n<p>Max Temp: ${daily.temperature_2m_max[index]}°C</p>\n<p>Min Temp: ${daily.temperature_2m_min[index]}°C</p>\n<p>Weather Code: ${daily.weathercode[index]}</p>`;
        weatherResultDiv.appendChild(forecastDiv);
    });
}