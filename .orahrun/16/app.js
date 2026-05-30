const getWeatherData = async (city) => {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=40.7128&longitude=-74.0060&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode&timezone=America/New_York`);
    const data = await response.json();
    return data;
};

const renderCurrentWeather = (data) => {
    const weatherCard = document.getElementById('current-weather');
    weatherCard.innerHTML = `
        <h2>${data.city}</h2>
        <p>Temperature: ${data.current.temperature}°C</p>
        <p>Feels Like: ${data.current.feelsLike}°C</p>
        <p>Humidity: ${data.current.humidity}%</p>
        <p>Wind Speed: ${data.current.windSpeed} m/s</p>
    `;
};

const renderWeeklyForecast = (data) => {
    const forecastStrip = document.getElementById('weekly-forecast');
    forecastStrip.innerHTML = '';
    data.daily.forEach((day) => {
        forecastStrip.innerHTML += `
            <div class='forecast-day'>
                <h4>${new Date(day.date).toLocaleDateString()}</h4>
                <p>High: ${day.temperature_2m_max}°C</p>
                <p>Low: ${day.temperature_2m_min}°C</p>
                <img class='icon' src='https://weather.icon.url/${day.weathercode}.png' alt='weather icon'/>
            </div>
        `;
    });
};

document.getElementById('search-button').addEventListener('click', async () => {
    const city = document.getElementById('city-input').value;
    const data = await getWeatherData(city);
    renderCurrentWeather(data);
    renderWeeklyForecast(data);
});

document.getElementById('toggle-theme').addEventListener('click', () => {
    document.body.classList.toggle('light-theme');
});

window.onload = async () => {
    const initialData = await getWeatherData('New York');
    renderCurrentWeather(initialData);
    renderWeeklyForecast(initialData);
};