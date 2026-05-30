const searchButton = document.getElementById('searchButton');
const locationInput = document.getElementById('locationInput');
const weatherInfo = document.getElementById('weatherInfo');
const errorMsg = document.getElementById('errorMsg');

searchButton.addEventListener('click', () => {
    const location = locationInput.value;
    if (location) {
        fetchWeather(location);
    } else {
        showError('Please enter a location.');
    }
});

async function fetchWeather(location) {
    const apiUrl = `https://api.open-meteo.com/v1/forecast?latitude=35.6895&longitude=139.6917&current_weather=true`;
    try {
        const response = await fetch(apiUrl);
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        displayWeather(data);
    } catch (error) {
        showError('Failed to fetch weather data.');
    }
}

function displayWeather(data) {
    const { current_weather } = data;
    document.getElementById('cityName').innerText = 'Weather in Tokyo'; // Replace with dynamic city name
    document.getElementById('temperature').innerText = `Temperature: ${current_weather.temperature}°C`;
    document.getElementById('description').innerText = `Description: ${current_weather.weathercode}`;
    document.getElementById('humidity').innerText = `Humidity: ${current_weather.humidity}%`;
    document.getElementById('windSpeed').innerText = `Wind Speed: ${current_weather.windspeed} km/h`;
    errorMsg.innerText = '';
}

function showError(message) {
    errorMsg.innerText = message;
    weatherInfo.style.display = 'none';
}
